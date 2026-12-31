"""订单只读展示入口。按买家声明与后台岗位筛选商品、工单、地址和操作资格。"""

from datetime import datetime
from typing import cast

from qihe.core.errors import missing
from qihe.repositories import artwork, funds
from qihe.repositories import orders as repo
from qihe.repositories.base import now
from qihe.schemas.checkout import Address, DeliveryGroup
from qihe.schemas.common import OrderStatus, PaymentMode, PaymentStatus, TicketKind, TicketStatus
from qihe.schemas.fulfillment import DispatchLot, ReturnReceiptResponse
from qihe.schemas.orders import (
    AdminOrderResponse,
    OrderResponse,
    OrderSummary,
    Shipment,
    ShippingSync,
    TicketResponse,
)
from qihe.services import channel_scope, return_amounts
from qihe.services.access import permissions
from qihe.services.context import Work

# 保留历史调用入口。付款、退款与发货调用同一份规则，不在展示层复制权限或库存判定。
from qihe.services.order_review import Review as Review
from qihe.services.order_review import groups as groups
from qihe.services.order_review import review as review


async def load(
    work: Work, order_id: str, *, buyer: bool = True, editing: bool = True
) -> repo.Order:
    """按本店和买家身份查单，默认取写锁。越界与不存在均返回同一错误。"""
    row = await repo.order(
        work.db, work.store.code, order_id, work.actor if buyer else None, editing=editing
    )
    if row is None:
        raise missing()
    return row


def summary(order: repo.Order) -> OrderSummary:
    """列表摘要只给出查单所需的状态与分值，不带商品、地址或工单正文。"""
    return OrderSummary(
        id=order.id,
        order_no=order.number,
        status=cast(OrderStatus, order.status),
        payment_status=cast(PaymentStatus, order.payment_status),
        total_cents=order.total_cents,
        refunded_cents=order.refunded_cents,
        item_count=order.item_count,
        created_at=order.created_at,
        expires_at=order.expires_at,
    )


def receipt(row: funds.ReturnReceipt) -> ReturnReceiptResponse:
    """实收摘要与资金状态分别展示，隐藏仓库依据和可识别个人的细节。"""
    return ReturnReceiptResponse(
        id=row.id,
        ticket_id=row.ticket_id,
        created_at=row.created_at,
        received=row.received,
        restocked=row.restocked,
        quarantined=row.quarantined,
    )


def ticket(work: Work, row: funds.Ticket, *, hidden: bool = False) -> TicketResponse:
    """私密行的留言可能包含商品名称，未声明时仅显示处理进度。"""
    return TicketResponse(
        id=row.id,
        order_id=row.order_id,
        sku_id=row.sku_id,
        kind=cast(TicketKind, row.kind),
        status=cast(TicketStatus, row.status),
        description="" if hidden else work.security.open(row.description_secret),
        reply=work.security.open(row.reply_secret) if row.reply_secret and not hidden else "",
        created_at=row.created_at,
        return_requested=row.return_requested,
        return_quantity=row.return_quantity,
        refund_cents=row.refund_cents,
        refund_verified=row.refund_verified,
        inspection=receipt(row.inspection) if row.return_requested and row.inspection else None,
    )


async def _visible_groups(
    work: Work, shop: str, original: list[DeliveryGroup], *, show_private: bool
) -> tuple[list[DeliveryGroup], set[str]]:
    """先按本次授权裁剪，再批量取图。隐藏规格编号只用于判断对应工单是否需要脱敏。"""
    visible_groups: list[DeliveryGroup] = []
    hidden: set[str] = set()
    for group in original:
        if group.department == "PRIVATE" and not show_private:
            hidden.update(line.sku_id for line in group.items)
        else:
            visible_groups.append(group)
    # 详情中只回填仍有效的原图，不能用最新货架资料替代历史成交快照。
    keys = {
        line.image_key
        for group in visible_groups
        for line in group.items
        if line.image_key.startswith("img_")
    }
    pictures = await artwork.selected(work.db, shop, keys)
    for group in visible_groups:
        for line in group.items:
            line.image_data = pictures.get((group.department, line.image_key), "")
    return visible_groups, hidden


def _show_returnable(
    groups: list[DeliveryGroup], dispatched: list[DispatchLot], tickets: list[funds.Ticket]
) -> None:
    """只修改本次响应的行和批次副本。实收即占用退货余量，不需要等待财务核销。"""
    # 工单已批量加载实收关系。没有实收时保留原来的缺省值，保持老客户端行为。
    received = return_amounts.received([row.inspection for row in tickets if row.inspection])
    if not received.units:
        return
    for group in groups:
        for line in group.items:
            line.returnable_quantity = max(0, line.quantity - received.units[line.sku_id])
    for lot in dispatched:
        lot.returnable_quantity = max(0, lot.quantity - received.lots[lot.sku_id, lot.lot_no])


def _hold_reason(order: repo.Order, reason: str, *, refund_open: bool, instant: datetime) -> str:
    """交易复核原因优先，资金未决和超时提示随后。仅用于页面解释，不修改交易状态。"""
    if reason:
        return reason
    if refund_open and order.status == "PAID" and order.payment_status == "SUCCESS":
        return "退款申请待处理"
    if order.payment_status == "REFUNDING":
        return "款项正在原路退回，请稍后核实"
    if order.status == "PENDING_PAYMENT":
        if order.expires_at <= instant:
            return "订单已超时，正在核对支付状态"
        if order.payment_status == "PENDING":
            return "支付结果待核实，请先查询原订单"
    return ""


async def detail(work: Work, order: repo.Order, *, admin: bool = False) -> OrderResponse:
    """按当前身份展示原单。仅允许发货的后台岗位获得完整地址，只有买家微信确认收货需商户单号。"""
    check = await review(work, order, age_required=not admin)
    pending = order.status == "PENDING_PAYMENT"
    paid = order.status == "PAID" and order.payment_status == "SUCCESS"
    grants = permissions(work.account) if admin else ()
    visible_groups, hidden = await _visible_groups(
        work, order.shop, check.original, show_private=admin or work.age_confirmed
    )
    tickets = await funds.tickets(work.db, order.shop, order_id=order.id)
    _show_returnable(visible_groups, check.dispatched, tickets)
    reason = _hold_reason(
        order,
        check.reason,
        refund_open=any(t.kind == "REFUND" and t.status == "OPEN" for t in tickets),
        instant=now(),
    )
    payment = await funds.payment(work.db, order.id)
    can_confirm = (
        order.status == "SHIPPED"
        and order.payment_status == "SUCCESS"
        and not reason
        and order.mode == work.runtime.config.mode
        and order.shipping_sync in ("NOT_REQUIRED", "SYNCED")
    )
    merchant_no = (
        payment.id if can_confirm and not admin and payment and order.mode == "WECHAT" else ""
    )
    address = Address.model_validate_json(work.security.open(order.address_secret))
    response = OrderResponse(
        **summary(order).model_dump(),
        groups=visible_groups,
        subtotal_cents=order.subtotal_cents,
        freight_cents=order.freight_cents,
        receiver_summary=f"{address.name[:1]}** · {address.phone[:3]}****{address.phone[-4:]} · {address.province}",
        shipments=[Shipment.model_validate(s) for s in order.shipments],
        # 后台仓配可看退货实收信息，只有具备客服权限的员工才允许查阅工单正文。
        tickets=[
            ticket(
                work,
                t,
                hidden=t.sku_id in hidden or (admin and "SERVICE" not in grants),
            )
            for t in tickets
            if not admin or "SERVICE" in grants or (t.return_requested and "RETURNS" in grants)
        ],
        can_pay=not admin and pending and order.payment_status == "UNPAID" and not reason,
        can_cancel=not admin
        and pending
        and order.payment_status in ("UNPAID", "PENDING")
        and channel_scope.matches(work.runtime.config, order),
        can_confirm=can_confirm and not admin,
        can_request_service=not admin
        and order.payment_status in ("SUCCESS", "REFUNDING", "REFUNDED"),
        hold_reason=reason,
        receipt_mode=cast(PaymentMode, order.mode) if can_confirm and not admin else "DISABLED",
        merchant_trade_no=merchant_no,
        shipping_sync=cast(ShippingSync, order.shipping_sync),
    )
    if not admin:
        return response
    can_ship = paid and not reason and "SHIP" in grants
    return AdminOrderResponse(
        **response.model_dump(),
        can_ship=can_ship,
        delivery_address=address if can_ship else None,
        batch_numbers=check.lots,
        dispatch_lots=check.dispatched if "RETURNS" in grants else [],
        revision=order.revision,
        internal_note=work.security.open(order.internal_note_secret)
        if order.internal_note_secret and "ADJUST" in grants
        else "",
    )


async def admin_detail(work: Work, order: repo.Order) -> AdminOrderResponse:
    """管理员详情不作为普通买家响应返回，避免多余字段意外泄露。"""
    value = await detail(work, order, admin=True)
    assert isinstance(value, AdminOrderResponse)
    return value
