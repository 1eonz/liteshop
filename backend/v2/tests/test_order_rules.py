"""固定核对时刻和订单快照，独立验证原单提示、历史数据隔离和日用促销的分值边界。"""

from datetime import UTC, datetime, timedelta

import pytest

from qihe.core.errors import ApiError
from qihe.repositories.marketing import Campaign, Entitlement
from qihe.repositories.orders import Order
from qihe.schemas.checkout import DeliveryGroup, OrderLine
from qihe.services import offer_rules, order_review, order_views

# 样例日期只用于比较先后。显式传入 UTC，测试不会受执行时机器日期和时区影响。
CHECK_AT = datetime(2026, 1, 1, tzinfo=UTC)


def _line(sku: str, unit_cents: int, quantity: int = 1) -> OrderLine:
    """建立最小日用成交行。单价单位为分，未指定件数时每行一件。"""
    return OrderLine(
        sku_id=sku,
        product_id="towel",
        title="本机样品",
        sku_label=sku,
        image_key="towel",
        department="DAILY",
        price_cents=unit_cents,
        quantity=quantity,
    )


def test_display_never_changes_stored_order() -> None:
    """展示层回填图片和退回余量后，下一次解析同一成交快照仍得到原始内容。"""
    group = DeliveryGroup(
        department="DAILY", packaging="普通", freight_cents=600, items=[_line("A", 700, 2)]
    )
    order = Order(groups=[group.model_dump()])
    first = order_review.groups(order)
    first[0].items[0].returnable_quantity = 1
    first[0].items[0].image_data = "本次临时内容"
    assert order_views.groups(order) == [group]


def test_hold_priority_does_not_change_order() -> None:
    """过期与待支付结果同时出现时先提示超时，已有复核异常优先于超时。查单不负责关单。"""
    order = Order(status="PENDING_PAYMENT", payment_status="PENDING", expires_at=CHECK_AT)
    before = CHECK_AT - timedelta(microseconds=1)
    assert "支付结果" in order_views._hold_reason(order, "", refund_open=False, instant=before)
    assert "已超时" in order_views._hold_reason(order, "", refund_open=False, instant=CHECK_AT)
    reason = "库存分配异常"
    assert order_views._hold_reason(order, reason, refund_open=False, instant=CHECK_AT) == reason
    assert (order.status, order.payment_status) == ("PENDING_PAYMENT", "PENDING")


def test_held_offer_at_limit_and_deadline() -> None:
    """一个名额被本人领取后，允许有效期内继续用券，到期保留支付中原单的占用状态。"""
    start = CHECK_AT - timedelta(hours=1)
    row = Campaign(active=True, starts_at=start, ends_at=CHECK_AT, limit=1)
    claimed = Entitlement(status="CLAIMED")
    assert offer_rules.offer_status(row, None, 0, start) == "AVAILABLE"
    assert offer_rules.offer_status(row, None, 1, start) == "ENDED"
    assert offer_rules.offer_status(row, claimed, 1, start) == "CLAIMED"
    assert offer_rules.offer_status(row, claimed, 1, CHECK_AT) == "ENDED"
    reserved = Entitlement(status="RESERVED")
    assert offer_rules.offer_status(row, reserved, 1, CHECK_AT) == "RESERVED"


def test_round_payable_then_allocate_discount() -> None:
    """五折的半分先在应付金额上四舍五入。三行各 101 分，实付 152 分，优惠 151 分。"""
    campaign = Campaign(kind="PERCENT", value=5000, threshold_cents=303)
    lines = [_line(sku, 101) for sku in ("A", "B", "C")]
    amount = offer_rules.discount_cents(campaign, "CLAIMED", 303)
    assert amount == 151
    assert offer_rules.line_discounts(lines, 303, amount) == [50, 50, 51]
    assert all(line.discount_cents == 0 for line in lines)


def test_invalid_last_line_leaves_first_line_unchanged() -> None:
    """两分优惠分到最后一件时实付不足一分；整笔报价拒绝且未对前面的行写入折扣。"""
    lines = [_line("A", 100), _line("B", 1)]
    with pytest.raises(ApiError, match="至少一分"):
        offer_rules.line_discounts(lines, 101, 2)
    assert [line.discount_cents for line in lines] == [0, 0]
