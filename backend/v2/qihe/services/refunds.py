"""只支持未发货整单原路退款。渠道资金、仓配释放和工单处理依次核对。"""

from qihe.core.errors import conflict, missing
from qihe.platform.channel import RefundResult
from qihe.repositories import funds, orders
from qihe.repositories.base import insert
from qihe.services import inventory, settlement
from qihe.services import order_views as views
from qihe.services.context import Work


async def begin(work: Work, order: orders.Order, ticket: funds.Ticket) -> funds.Payment:
    """在订单锁下保留唯一退款编号，退款中订单不能继续发货或重复申请。"""
    payment = await funds.payment(work.db, order.id)
    if (
        ticket.kind != "REFUND"
        or order.status != "PAID"
        or order.payment_status != "SUCCESS"
        or not payment
        or not payment.transaction_id
        or payment.status != "SUCCESS"
        or order.mode != work.runtime.config.mode
        or await funds.needs_review(work.db, order.id)
    ):
        raise conflict("仅支持已核实付款且未发货的整单退款")
    if await funds.refund(work.db, payment.id):
        raise conflict("退款申请正在处理")
    await insert(
        work.db,
        funds.Refund(
            payment_id=payment.id,
            ticket_id=ticket.id,
            amount_cents=order.total_cents,
            submitted=True,
        ),
    )
    payment.status = "REFUNDING"
    order.payment_status = "REFUNDING"
    return payment


async def verify(
    work: Work, order: orders.Order, payment: funds.Payment, *, initial: bool = False
) -> None:
    """网络异常保留 REFUNDING，下次先查唯一退款号；仅确认全额退款成功后释放本单占用。"""
    if await funds.needs_review(work.db, order.id):
        raise conflict("有异常到账需要人工核对")
    if order.mode == "WECHAT":
        await work.reserve_channel("refund", order.id)
    if order.status == "CANCELLED":
        await _verify_late(work, order, payment)
        return
    refund = await funds.refund(work.db, payment.id)
    if not refund or not payment.transaction_id:
        raise missing()
    if refund.verified:
        return
    if (
        order.status != "PAID"
        or order.payment_status != "REFUNDING"
        or payment.status != "REFUNDING"
        or order.mode != work.runtime.config.mode
        or refund.amount_cents != order.total_cents
    ):
        raise conflict()
    ticket = await funds.ticket(work.db, order.shop, refund.ticket_id)
    if not ticket or ticket.order_id != order.id:
        raise missing()
    if order.mode == "LOCAL":
        result = RefundResult("SUCCESS", "local-" + refund.id)
    else:
        async with work.outside():
            result = await work.channel.refund(
                refund.id, payment.transaction_id, refund.amount_cents, query=not initial
            )
            if result.status == "ABSENT":
                result = await work.channel.refund(
                    refund.id, payment.transaction_id, refund.amount_cents, query=False
                )
        await settlement.refresh(work, order, payment)
        refund = await funds.refund(work.db, payment.id)
        if not refund:
            raise missing()
        ticket = await funds.ticket(work.db, order.shop, refund.ticket_id)
        if not ticket or ticket.order_id != order.id:
            raise missing()
        if refund.verified:
            return
        if order.status != "PAID" or payment.status != "REFUNDING":
            raise conflict()
    if result.status != "SUCCESS" or not result.reference:
        return
    check = await views.review(work, order, editing=True, age_required=False)
    await inventory.finish(work, check.allocations, shipping=False)
    refund.verified = True
    refund.channel_id = result.reference
    order.payment_status = "REFUNDED"
    payment.status = "REFUNDED"
    ticket.status = "RESOLVED"
    await settlement.advance(work, order, "PAID", "CANCELLED")
    await work.audit("refundConfirmed", order.id)


async def _verify_late(work: Work, order: orders.Order, payment: funds.Payment) -> None:
    """迟到款不经过人工工单，始终查询原退款号后再提交。取消时已释放库存，此处只动资金。"""
    event = await funds.late_refund(work.db, payment.id)
    if not event or not payment.transaction_id:
        raise missing()
    if event.verified:
        return
    if (
        payment.status != "REFUNDING"
        or order.payment_status != "REFUNDING"
        or event.amount_cents != order.total_cents
        or order.mode != "WECHAT"
    ):
        raise conflict()
    async with work.outside():
        result = await work.channel.refund(
            event.id, payment.transaction_id, event.amount_cents, query=True
        )
        if result.status == "ABSENT":
            result = await work.channel.refund(
                event.id, payment.transaction_id, event.amount_cents, query=False
            )
    await settlement.refresh(work, order, payment)
    event = await funds.late_refund(work.db, payment.id)
    if not event:
        raise missing()
    if event.verified or result.status != "SUCCESS" or not result.reference:
        return
    if order.status != "CANCELLED" or order.payment_status != "REFUNDING":
        raise conflict()
    event.channel_id = result.reference
    event.verified = True
    payment.status = "REFUNDED"
    order.payment_status = "REFUNDED"
    await work.audit("lateRefundConfirmed", order.id)
