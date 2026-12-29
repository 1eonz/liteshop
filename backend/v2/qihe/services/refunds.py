"""未交运整退释放原占用，交运后退回需先核验实收且不重复动库存。"""

from dataclasses import dataclass

from qihe.core.errors import conflict, missing
from qihe.platform.channel import RefundResult
from qihe.repositories import funds, orders
from qihe.repositories.base import insert, now
from qihe.services import channel_scope, inventory, marketing, notices, return_amounts, settlement
from qihe.services import order_views as views
from qihe.services.context import Work


def receipt_matches(order: orders.Order, ticket: funds.Ticket) -> bool:
    """退回凭据必须同时匹配原单、工单、件数；普通退款只能在尚未出库时发起。"""
    if not ticket.return_requested:
        return order.status == "PAID"
    receipt = ticket.inspection
    return bool(
        order.status in ("SHIPPED", "COMPLETED")
        and receipt
        and receipt.order_id == order.id
        and receipt.ticket_id == ticket.id
        and receipt.received == (ticket.return_quantity or order.item_count)
    )


async def check_amount(
    work: Work, order: orders.Order, payment: funds.Payment, ticket: funds.Ticket
) -> None:
    """提交和核销都要独立核对原到账、已退流水和申请金额，不能信任单一缓存数值。"""
    charge = await funds.charge(work.db, payment.transaction_id or "")
    amount = await return_amounts.quote(
        work, order, ticket.sku_id, ticket.return_quantity, exclude=ticket.id
    )
    if (
        not charge
        or charge.order_id != order.id
        or charge.payment_id != payment.id
        or charge.amount_cents != order.total_cents
        or ticket.refund_verified
        or amount != ticket.refund_cents
        or await funds.confirmed_cents(work.db, payment.id) != order.refunded_cents
    ):
        raise conflict("本单支付、申请及退款记录需人工核对")


async def begin(work: Work, order: orders.Order, ticket: funds.Ticket) -> funds.Payment:
    """在订单锁下保留唯一退款编号，退款中订单不能继续发货或重复申请。"""
    channel_scope.require(work.runtime.config, order)
    payment = await funds.payment(work.db, order.id)
    if (
        ticket.kind != "REFUND"
        or not receipt_matches(order, ticket)
        or order.payment_status != "SUCCESS"
        or not payment
        or not payment.transaction_id
        or payment.status != "SUCCESS"
        or await funds.needs_review(work.db, order.id)
    ):
        raise conflict("请先核实付款及退回实收情况")
    await check_amount(work, order, payment, ticket)
    active = await funds.refund(work.db, payment.id)
    if active and not active.verified:
        raise conflict("退款申请正在处理")
    await insert(
        work.db,
        funds.Refund(
            payment_id=payment.id,
            ticket_id=ticket.id,
            amount_cents=ticket.refund_cents,
            submitted=True,
        ),
    )
    payment.status = "REFUNDING"
    order.payment_status = "REFUNDING"
    return payment


@dataclass(frozen=True)
class RefundTarget:
    """核对后的退款归属。普通订单关联工单并释放库存，已取消订单的迟到款仅更新资金记录。"""

    event: funds.Refund | funds.LateRefund
    transaction: str
    ticket: funds.Ticket | None

    @property
    def identity(self) -> tuple[str, str, int, str]:
        """返回不可变的渠道核对字段，避免 ORM 重新加载后把变化前后的值误当成相同。"""
        return (
            self.event.id,
            self.transaction,
            self.event.amount_cents,
            self.ticket.id if self.ticket else "",
        )


async def _target(work: Work, order: orders.Order, payment: funds.Payment) -> RefundTarget | None:
    """外部调用前后都复查支付流水、金额、异常到账和原工单，已确认的退款重入不再动库存。"""
    channel_scope.require(work.runtime.config, order)
    if payment.order_id != order.id or not payment.transaction_id:
        raise missing()
    if await funds.needs_review(work.db, order.id):
        raise conflict("有异常到账需要人工核对")
    event: funds.Refund | funds.LateRefund | None = await funds.refund(work.db, payment.id)
    if event is None:
        event = await funds.late_refund(work.db, payment.id)
    if event is None:
        raise missing()
    if event.verified:
        return None
    if (
        order.payment_status != "REFUNDING"
        or payment.status != "REFUNDING"
        or not 0 < event.amount_cents <= order.total_cents - order.refunded_cents
    ):
        raise conflict()
    if isinstance(event, funds.LateRefund):
        if (
            order.status != "CANCELLED"
            or order.mode != "WECHAT"
            or event.amount_cents != order.total_cents
        ):
            raise conflict()
        return RefundTarget(event, payment.transaction_id, None)
    ticket = await funds.ticket(work.db, order.shop, event.ticket_id)
    if (
        not ticket
        or ticket.order_id != order.id
        or ticket.kind != "REFUND"
        or ticket.status != "OPEN"
    ):
        raise missing()
    await check_amount(work, order, payment, ticket)
    if not receipt_matches(order, ticket) or event.amount_cents != ticket.refund_cents:
        raise conflict()
    return RefundTarget(event, payment.transaction_id, ticket)


async def verify(
    work: Work, order: orders.Order, payment: funds.Payment, *, initial: bool = False
) -> None:
    """网络异常保留 REFUNDING，下次先查唯一退款号；仅确认全额退款成功后释放本单占用。"""
    target = await _target(work, order, payment)
    if target is None:
        return
    if order.mode == "LOCAL":
        result = RefundResult("SUCCESS", "local-" + target.event.id)
    else:
        await work.reserve_channel("refund", order.id)
        identity = target.identity
        total = order.total_cents
        reference, transaction, amount, _ = identity
        # 迟到款从补偿任务进入，必须先查原退款号；只有首次人工受理可直接提交。
        query = not initial or target.ticket is None
        async with work.outside():
            result = await work.channel.refund(
                reference, transaction, amount, query=query, total=total
            )
            if query and result.status == "ABSENT":
                result = await work.channel.refund(
                    reference, transaction, amount, query=False, total=total
                )
        await settlement.refresh(work, order, payment)
        if payment.transaction_id != transaction or order.total_cents != total:
            raise conflict("退款资料变化，请按原渠道核实")
        target = await _target(work, order, payment)
        if target is None:
            return
        if target.identity != identity:
            raise conflict("退款资料变化，请按原渠道核实")
    if result.status != "SUCCESS" or not result.reference:
        return
    # 普通退款要与原分配和工单在同一事务推进。迟到款取消时已经释放，不能再碰后续订单的占用。
    if target.ticket:
        if not target.ticket.return_requested:
            check = await views.review(work, order, editing=True, age_required=False)
            await inventory.finish(work, check.allocations, shipping=False)
            await settlement.advance(work, order, "PAID", "CANCELLED")
        # 出库后的实收已由仓库登记，财务退款不能再次增加实物或撤销历史物流。
        target.ticket.status = "RESOLVED"
        target.ticket.refund_verified = True
    target.event.verified = True
    target.event.verified_at = now()
    target.event.channel_id = result.reference
    # 已交运原单在部分退款后仍支持签收与后续申请。累计退清才标为全额退款。
    order.refunded_cents += target.event.amount_cents
    await marketing.refund(work, order)
    order.payment_status = "REFUNDED" if order.refunded_cents == order.total_cents else "SUCCESS"
    payment.status = order.payment_status
    # 实收、提交和未决不能产生到账通知。分次退款分别以核实的事件号去重。
    await notices.publish(work, [order.id], "REFUND", target.event.id)
    await work.audit("refundConfirmed" if target.ticket else "lateRefundConfirmed", order.id)
