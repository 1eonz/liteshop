"""运营处理原单。备注、同省改址、未确认付款取消和单行减价分别校验，均按订单版本留痕。"""

from qihe.core.errors import conflict, invalid, missing
from qihe.repositories import funds, orders
from qihe.repositories.base import insert, now
from qihe.schemas.checkout import Address
from qihe.schemas.fulfillment import OrderChange
from qihe.schemas.orders import AdminOrderResponse
from qihe.services import addresses, channel_scope, freight, order_views, payments
from qihe.services.context import Work


def address(work: Work, order: orders.Order, body: OrderChange, entry: orders.Adjustment) -> None:
    """收件信息只允许同省更正，无法验证的省份或已出库订单不能改址。"""
    assert body.address
    if order.status not in ("PENDING_PAYMENT", "PAID") or order.payment_status not in (
        "UNPAID",
        "SUCCESS",
    ):
        raise conflict("当前交易状态不可改址")
    original = Address.model_validate_json(work.security.open(order.address_secret))
    if freight.location(body.address.province) != freight.location(original.province):
        raise conflict("跨省配送需取消后重新下单")
    for group in order_views.groups(order):
        freight.allowed_rule(work, group.department, body.address.province)
    entry.previous_address_secret = order.address_secret
    order.address_secret = addresses.encode(work, body.address)


async def discount(
    work: Work, order: orders.Order, body: OrderChange, entry: orders.Adjustment
) -> None:
    """仅在从未申请支付的待付款原单减价。按整数分重算组内各行和总额，成交运费不变。"""
    if (
        order.status != "PENDING_PAYMENT"
        or order.payment_status != "UNPAID"
        or order.expires_at <= now()
        or await funds.attempted(work.db, order.id)
    ):
        raise conflict("订单已超时或已尝试支付，请核实后取消重下")
    (await order_views.review(work, order, age_required=False)).require()
    groups = order_views.groups(order)
    lines = [item for group in groups for item in group.items]
    selected = [item for item in lines if item.sku_id == body.sku_id]
    if len(selected) != 1:
        raise missing()
    line = selected[0]
    if body.price_cents >= line.price_cents:
        raise invalid("priceCents")
    entry.sku_id = line.sku_id
    entry.previous_cents = line.price_cents
    entry.revised_cents = body.price_cents
    line.price_cents = body.price_cents
    order.groups = [group.model_dump() for group in groups]
    order.subtotal_cents = sum(item.price_cents * item.quantity for item in lines)
    order.total_cents = order.subtotal_cents + order.freight_cents


async def change(work: Work, order_id: str, body: OrderChange) -> AdminOrderResponse:
    """先取原单锁，再核实版本和资金。回执只能读取已变更的状态，不能再次扣减价格。"""
    previous = await work.intent("changeOrder", body, order_id)
    order = await order_views.load(work, order_id, buyer=False)
    if previous:
        return await order_views.admin_detail(work, order)
    if body.revision != order.revision:
        raise conflict()
    reason = body.reason.strip()
    if not reason or "\x00" in reason:
        raise invalid("reason")
    if body.action != "NOTE":
        channel_scope.require(work.runtime.config, order)
        if await funds.needs_review(work.db, order.id):
            raise conflict("原交易待核实")
    entry = orders.Adjustment(
        order_id=order.id,
        actor=work.actor,
        revision=order.revision + 1,
        action=body.action,
        reason_secret=work.security.seal(reason),
    )
    if body.action == "NOTE":
        order.internal_note_secret = entry.reason_secret
    elif body.action == "ADDRESS":
        address(work, order, body, entry)
    elif body.action == "PRICE":
        if any(line.discount_cents for group in order_views.groups(order) for line in group.items):
            raise conflict("已享优惠的订单不能重复改价")
        await discount(work, order, body, entry)
    else:
        # 在途单先走原支付查证，不在运营取消操作中跨越外部网络后继续使用过时的修订号。
        if order.payment_status != "UNPAID" or await funds.payment(work.db, order.id):
            raise conflict("请先核实原支付状态")
        await payments.cancel_unpaid(work, order)
    order.revision = entry.revision
    await insert(work.db, entry)
    await work.record(
        "changeOrder",
        order.id,
        body,
        order.id,
        change=f"原单变更 {body.action}，版本 {order.revision}",
    )
    return await order_views.admin_detail(work, order)
