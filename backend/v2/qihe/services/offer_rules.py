"""日用活动判定和优惠分摊。仅使用调用方已取回的数据，不读数据库、不占名额、不修改商品行。"""

from datetime import datetime
from typing import cast

from qihe.core.errors import conflict
from qihe.repositories import marketing as repo
from qihe.schemas.checkout import OrderLine
from qihe.schemas.marketing import OfferStatus


def active(row: repo.Campaign, instant: datetime) -> bool:
    """用带时区的同一核对时刻判断有效期。包含开始时刻，达到结束时刻即停止新领取和下单。"""
    return row.active and row.starts_at <= instant < row.ends_at


def offer_status(
    row: repo.Campaign, item: repo.Entitlement | None, claimed: int, instant: datetime
) -> OfferStatus:
    """已占用或已核销的原单始终可追溯；活动满额只阻止新领取，不剥夺本人已领到的券。"""
    if item and item.status in ("USED", "RESERVED"):
        return cast(OfferStatus, item.status)
    if not active(row, instant) or (not item and claimed >= row.limit):
        return "ENDED"
    return "CLAIMED" if item else "AVAILABLE"


def discount_cents(row: repo.Campaign, status: OfferStatus, subtotal_cents: int) -> int:
    """核对资格后给出整单减免分值，输入是活动前商品小计，运费不参与门槛或折扣。"""
    expected = "AVAILABLE" if row.kind == "FULL_REDUCTION" else "CLAIMED"
    if status != expected or subtotal_cents < row.threshold_cents:
        raise conflict("未达到活动条件，请核对优惠选择")
    amount = row.value
    if row.kind == "PERCENT":
        # value 是应付万分比。加半个分母做正数四舍五入，先算应付再求优惠，避免半分舍入方向相反。
        due_cents = (subtotal_cents * row.value + 5000) // 10000
        amount = subtotal_cents - due_cents
    if not 0 < amount < subtotal_cents:
        raise conflict("优惠超出本单可用金额")
    return amount


def line_discounts(lines: list[OrderLine], subtotal_cents: int, amount_cents: int) -> list[int]:
    """按原顺序返回每行优惠的整数分，调用前已核实商品小计和总优惠。任一件不足一分即整体拒绝。"""
    gross = allocated = 0
    result = []
    for line in lines:
        original = line.price_cents * line.quantity
        gross += original
        # 两次累计值相减可保留尾分。例如三行等价商品分摊两分钱，依次得到 0、1、1 分。
        through = gross * amount_cents // subtotal_cents
        share = through - allocated
        if original - share < line.quantity:
            raise conflict("优惠后每件实付至少一分")
        result.append(share)
        allocated = through
    return result
