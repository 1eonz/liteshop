"""只按成交快照核定退货件数、批次余额和应退分值。调用方先取得原单锁。"""

from collections import Counter
from dataclasses import dataclass, field

from qihe.core.errors import conflict
from qihe.repositories import funds, orders
from qihe.schemas.checkout import DeliveryGroup
from qihe.schemas.fulfillment import ReturnItem
from qihe.services.context import Work


@dataclass
class Received:
    """原单已实收的 SKU 与批次件数。以工单维度排除正在核价的这一笔。"""

    units: Counter[str] = field(default_factory=Counter)
    lots: Counter[tuple[str, str]] = field(default_factory=Counter)


def received(rows: list[funds.ReturnReceipt], exclude: str = "") -> Received:
    """合并同一批次的密封件和隔离件。实收合计失配时禁止继续核销。"""
    result = Received()
    for row in rows:
        if row.ticket_id == exclude:
            continue
        items = [ReturnItem.model_validate(item) for item in row.items]
        if sum(item.quantity for item in items) != row.received:
            raise conflict("历史实收明细与总件数不符")
        for item in items:
            result.units[item.sku_id] += item.quantity
            result.lots[item.sku_id, item.lot_no] += item.quantity
    return result


def _value(groups: list[DeliveryGroup], units: Counter[str]) -> int:
    """先按各行实际成交额计算累计退回值，只有最后一件退清时才计入该组原运费。"""
    total = 0
    for group in groups:
        complete = True
        for line in group.items:
            quantity = units[line.sku_id]
            if quantity > line.quantity:
                raise conflict("申请件数超过原单剩余可退数量")
            # 同规格分次退回取两次累计分值的差，退完恰好等于原行实付。
            net = line.price_cents * line.quantity - line.discount_cents
            if net < line.quantity:
                raise conflict("商品实付金额需复核")
            total += net * quantity // line.quantity
            complete = complete and quantity == line.quantity
        if complete:
            total += group.freight_cents
    return total


async def quote(
    work: Work, order: orders.Order, sku_id: str, quantity: int, *, exclude: str = ""
) -> int:
    """整退以零件数标识。按件退回用两次累计值求差，重算时排除本工单刚登记的实收。"""
    groups = [DeliveryGroup.model_validate(group) for group in order.groups]
    lines = [line for group in groups for line in group.items]
    original = Counter({line.sku_id: line.quantity for line in lines})
    if (
        sku_id not in original
        or len(original) != len(lines)
        or original.total() != order.item_count
        or sum(group.freight_cents for group in groups) != order.freight_cents
        or _value(groups, original) != order.total_cents
    ):
        raise conflict("原订单金额或商品件数需复核")
    prior = received(await funds.receipts(work.db, order.id), exclude).units
    if not prior <= original or _value(groups, prior) != order.refunded_cents:
        raise conflict("历史实收或退款尚未核实")
    if not quantity:
        if prior:
            raise conflict("已有部分退回，请按剩余规格申请")
        return order.total_cents
    prior[sku_id] += quantity
    amount = _value(groups, prior) - order.refunded_cents
    if not 0 < amount <= order.total_cents - order.refunded_cents:
        raise conflict("可退金额异常，请联系门店")
    return amount
