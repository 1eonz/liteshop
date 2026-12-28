"""按订单行受理咨询、质量投诉与退款申请，工单答复不能代替支付渠道到账证明。"""

from qihe.core.errors import conflict, forbidden, invalid, missing
from qihe.repositories import funds
from qihe.repositories.base import insert
from qihe.schemas.common import PageResponse, PaginationQuery, TicketStatus
from qihe.schemas.orders import TicketCreate, TicketResponse, TicketUpdate
from qihe.services import channel_scope, notices, refunds, return_amounts
from qihe.services import order_views as views
from qihe.services.access import permissions
from qihe.services.context import Work


async def create(work: Work, order_id: str, body: TicketCreate) -> TicketResponse:
    """商品停业、召回或拆封后仍可反馈质量问题；私密留言重放也要求当前声明。"""
    replay = await work.intent("createTicket", body, order_id)
    order = await views.load(work, order_id)
    lines = {item.sku_id: item for group in views.groups(order) for item in group.items}
    if body.sku_id not in lines:
        raise missing()
    if lines[body.sku_id].department == "PRIVATE" and not work.age_confirmed:
        raise forbidden()
    if replay:
        original = await funds.ticket(work.db, order.shop, replay.resource)
        if not original or original.order_id != order.id:
            raise missing()
        return views.ticket(work, original)
    if not body.description.strip():
        raise invalid("description")
    if order.payment_status not in ("SUCCESS", "REFUNDING", "REFUNDED"):
        raise conflict("请在支付核实后申请订单服务")
    if body.return_requested and body.kind != "REFUND":
        raise invalid("returnRequested")
    if body.return_quantity and not body.return_requested:
        raise invalid("returnQuantity")
    amount = 0
    if body.kind == "REFUND":
        # 原交易无法核实仍可咨询、投诉；不能建立可能交给错误商户处理的退款意图。
        channel_scope.require(work.runtime.config, order)
        valid_status = (
            order.status in ("SHIPPED", "COMPLETED")
            if body.return_requested
            else order.status == "PAID"
        )
        if not valid_status or order.payment_status != "SUCCESS":
            raise conflict("请按当前履约状态选择未发货退款或退回商品")
        pending = await funds.tickets(work.db, order.shop, order_id=order.id, status="OPEN")
        if any(t.kind == "REFUND" for t in pending):
            raise conflict("本单已有退款申请")
        amount = await return_amounts.quote(work, order, body.sku_id, body.return_quantity)
    row = await insert(
        work.db,
        funds.Ticket(
            shop=order.shop,
            order_id=order.id,
            sku_id=body.sku_id,
            kind=body.kind,
            description_secret=work.security.seal(body.description),
            return_requested=body.return_requested,
            return_quantity=body.return_quantity,
            refund_cents=amount,
            inspection=None,
        ),
    )
    await work.record("createTicket", row.id, body, order_id)
    return views.ticket(work, row)


async def list_tickets(
    work: Work, page: PaginationQuery, status: TicketStatus | None
) -> PageResponse[TicketResponse]:
    """仅运营权限可见本店工单原文。"""
    rows, total = await funds.ticket_page(work.db, work.store.code, status, page.offset, page.size)
    return page.response([views.ticket(work, row) for row in rows], total)


async def _lookup(work: Work, ticket_id: str) -> funds.Ticket:
    """按店铺取工单；跨店访问与不存在均不回显内容。"""
    row = await funds.ticket(work.db, work.store.code, ticket_id)
    if not row:
        raise missing()
    return row


async def reply(work: Work, ticket_id: str, body: TicketUpdate) -> TicketResponse:
    """持久化退款意图和唯一编号后才能调用渠道，失败重试只能核实原单。"""
    # 资金权限必须在重放分支之前复核，客服不可借查询旧意图执行退款。
    if body.action == "REFUND" and "REFUND" not in permissions(work.account):
        raise forbidden()
    previous = await work.intent("replyTicket", body, ticket_id)
    initial = await _lookup(work, ticket_id)
    order = await views.load(work, initial.order_id, buyer=False)
    row = await _lookup(work, ticket_id)
    if body.action == "REFUND":
        channel_scope.require(work.runtime.config, order)
    if previous:
        # 前一笔回执迟到时不能误查后续独立工单的退款。
        if body.action == "REFUND" and row.status == "OPEN" and order.payment_status == "REFUNDING":
            payment = await funds.payment(work.db, order.id)
            if payment:
                await refunds.verify(work, order, payment)
                return views.ticket(work, await _lookup(work, ticket_id))
        return views.ticket(work, row)
    if not body.reply.strip():
        raise invalid("reply")
    if row.status != "OPEN" or (row.kind == "REFUND" and order.payment_status == "REFUNDING"):
        raise conflict("工单状态已变化，请刷新")
    if row.return_requested and row.inspection and body.action != "REFUND":
        raise conflict("已实收的退回不能直接关闭，请复核资金")
    row.reply_secret = work.security.seal(body.reply)
    if body.action == "REFUND":
        payment = await refunds.begin(work, order, row)
        await work.record("replyTicket", row.id, body, ticket_id)
        await refunds.verify(work, order, payment, initial=True)
        return views.ticket(work, await _lookup(work, ticket_id))
    if body.action == "RESOLVE" and row.kind == "REFUND":
        raise conflict("退款申请需明确拒绝或核实原路退款")
    await notices.publish(work, [order.id], "SERVICE", row.id)
    row.status = "REJECTED" if body.action == "REJECT" else "RESOLVED"
    await work.record("replyTicket", row.id, body, ticket_id)
    return views.ticket(work, row)
