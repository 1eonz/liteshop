"""复核原订单分配、店铺资格和金额状态，并针对买家与运营身份生成不同详情。"""

from collections import Counter
from dataclasses import dataclass
from typing import cast

from qihe.core.errors import ApiError, conflict, missing
from qihe.repositories import artwork, funds
from qihe.repositories import catalog as stock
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
from qihe.services import catalog, channel_scope, return_amounts
from qihe.services.access import permissions
from qihe.services.context import Work
from qihe.services.freight import allowed_rule


async def load(
    work: Work, order_id: str, *, buyer: bool = True, editing: bool = True
) -> repo.Order:
    """统一订单归属检查，后台和渠道也只能访问先前已解析的店铺。"""
    row = await repo.order(
        work.db, work.store.code, order_id, work.actor if buyer else None, editing=editing
    )
    if row is None:
        raise missing()
    return row


def summary(order: repo.Order) -> OrderSummary:
    """列表摘要只给出查单所需的状态与总额。"""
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


def groups(order: repo.Order) -> list[DeliveryGroup]:
    """校验历史快照与契约兼容，内部损坏时禁止继续履约。"""
    return [DeliveryGroup.model_validate(item) for item in order.groups]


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


@dataclass
class Review:
    """检查时已获得对应商品锁。结果只适用于当前事务，不得跨渠道检查点复用。"""

    reason: str
    allocations: list[stock.Allocation]
    lots: list[str]
    dispatched: list[DispatchLot]

    def require(self) -> None:
        """任何不满足条件的订单均需先处置异常。"""
        if self.reason:
            raise conflict(self.reason)


async def review(
    work: Work, order: repo.Order, *, editing: bool = False, age_required: bool = True
) -> Review:
    """按锁定时的真实商品、批次逐一核算，不用当前可售总量取代原分配。"""
    original = groups(order)
    requested = {line.sku_id: line.quantity for group in original for line in group.items}
    selections = await catalog.select_skus(work, list(requested), editing=editing)
    batches = {b.id: b for choice in selections.values() for b in choice.sku.batches}
    allocations = await stock.allocations(work.db, order.id)
    lots = [batches[a.batch_id].lot_no for a in allocations if a.batch_id in batches]
    dispatched = [
        DispatchLot(
            sku_id=batches[a.batch_id].sku_id,
            lot_no=batches[a.batch_id].lot_no,
            quantity=a.quantity,
        )
        for a in allocations
        if a.state == "SHIPPED" and a.batch_id in batches
    ]
    result = Review("", allocations, lots, dispatched)
    if not channel_scope.matches(work.runtime.config, order):
        result.reason = channel_scope.HOLD_REASON
        return result
    if await funds.needs_review(work.db, order.id):
        result.reason = "有到账异常，请联系门店核对"
        return result
    if order.status not in ("PENDING_PAYMENT", "PAID"):
        return result
    address = Address.model_validate_json(work.security.open(order.address_secret))
    totals: Counter[str] = Counter()
    for group in original:
        try:
            # 成交运费按快照保留，重新核对地区是否禁运，禁止按新费率重算旧单。
            allowed_rule(work, group.department, address.province)
        except ApiError:
            # 储运范围收窄时仍要支持查单、取消和退款，不能把可售性错误升级为详情不可用。
            result.reason = "当前配送条件已不适用，请联系门店"
            return result
        if sum(g.freight_cents for g in original) != order.freight_cents:
            result.reason = "配送条件已变化，请联系门店"
            return result
        if (group.department == "PRIVATE" and not order.private_consent) or (
            group.department == "OTC" and not order.otc_consent
        ):
            result.reason = "缺少必要的购买确认，请联系门店"
            return result
        for line in group.items:
            selected = selections.get(line.sku_id)
            if (
                not selected
                or selected.product.id != line.product_id
                or selected.product.department != group.department
            ):
                result.reason = "商品状态已变化，请联系门店"
                return result
            product = selected.product
            totals[product.id] += line.quantity
            result.reason = catalog.held(work, product, age_required=age_required)
            if totals[product.id] > product.max_per_order:
                result.reason = "已超过当前购买上限"
            if result.reason:
                return result
    reserved: Counter[str] = Counter()
    for allocation in allocations:
        batch = batches.get(allocation.batch_id)
        if (
            not batch
            or not catalog.usable(batch)
            or batch.locked < allocation.quantity
            or allocation.state != "RESERVED"
        ):
            result.reason = "原分配批次不可用，请联系门店"
            return result
        reserved[batch.sku_id] += allocation.quantity
    if dict(reserved) != requested:
        result.reason = "库存分配异常，请联系门店"
    elif (
        sum(
            item.quantity * item.price_cents - item.discount_cents
            for g in original
            for item in g.items
        )
        != order.subtotal_cents
    ):
        result.reason = "订购金额异常，请联系门店核对"
    return result


async def detail(work: Work, order: repo.Order, *, admin: bool = False) -> OrderResponse:
    """原买家可查历史与售后；未声明时隐藏私密组。商户支付单号只在微信确认收货时提供。"""
    check = await review(work, order, age_required=not admin)
    pending = order.status == "PENDING_PAYMENT"
    paid = order.status == "PAID" and order.payment_status == "SUCCESS"
    show_private = admin or work.age_confirmed
    original = groups(order)
    hidden = {
        item.sku_id
        for g in original
        if g.department == "PRIVATE" and not show_private
        for item in g.items
    }
    visible_groups = [g for g in original if g.department != "PRIVATE" or show_private]
    # 历史订单只加载仍有效且本次可见的上传图，不从链接或最新商品替换旧图。
    pictures = await artwork.selected(
        work.db,
        order.shop,
        {
            line.image_key
            for g in visible_groups
            for line in g.items
            if line.image_key.startswith("img_")
        },
    )
    for group in visible_groups:
        for line in group.items:
            line.image_data = pictures.get((group.department, line.image_key), "")
    tickets = await funds.tickets(work.db, order.shop, order_id=order.id)
    # 利用工单已批量加载的实收关系，不为每个规格另查数据库。
    received = return_amounts.received([row.inspection for row in tickets if row.inspection])
    if received.units:
        for group in original:
            for line in group.items:
                line.returnable_quantity = max(0, line.quantity - received.units[line.sku_id])
        for lot in check.dispatched:
            lot.returnable_quantity = max(0, lot.quantity - received.lots[lot.sku_id, lot.lot_no])
    refund_open = any(t.kind == "REFUND" and t.status == "OPEN" for t in tickets)
    if refund_open and paid and not check.reason:
        check.reason = "退款申请待处理"
    if order.payment_status == "REFUNDING" and not check.reason:
        check.reason = "款项正在原路退回，请稍后核实"
    if pending and order.expires_at <= now() and not check.reason:
        check.reason = "订单已超时，正在核对支付状态"
    if pending and order.payment_status == "PENDING" and not check.reason:
        check.reason = "支付结果待核实，请先查询原订单"
    payment = await funds.payment(work.db, order.id)
    can_confirm = (
        order.status == "SHIPPED"
        and order.payment_status == "SUCCESS"
        and not check.reason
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
        tickets=[
            ticket(
                work,
                t,
                hidden=t.sku_id in hidden or (admin and "SERVICE" not in permissions(work.account)),
            )
            for t in tickets
            if not admin
            or "SERVICE" in permissions(work.account)
            or (t.return_requested and "RETURNS" in permissions(work.account))
        ],
        can_pay=not admin and pending and order.payment_status == "UNPAID" and not check.reason,
        can_cancel=not admin
        and pending
        and order.payment_status in ("UNPAID", "PENDING")
        and channel_scope.matches(work.runtime.config, order),
        can_confirm=can_confirm and not admin,
        can_request_service=not admin
        and order.payment_status in ("SUCCESS", "REFUNDING", "REFUNDED"),
        hold_reason=check.reason,
        receipt_mode=cast(PaymentMode, order.mode) if can_confirm and not admin else "DISABLED",
        merchant_trade_no=merchant_no,
        shipping_sync=cast(ShippingSync, order.shipping_sync),
    )
    if not admin:
        return response
    can_ship = paid and not check.reason and "SHIP" in permissions(work.account)
    return AdminOrderResponse(
        **response.model_dump(),
        can_ship=can_ship,
        delivery_address=address if can_ship else None,
        batch_numbers=check.lots,
        dispatch_lots=check.dispatched if "RETURNS" in permissions(work.account) else [],
        revision=order.revision,
        internal_note=work.security.open(order.internal_note_secret)
        if order.internal_note_secret and "ADJUST" in permissions(work.account)
        else "",
    )


async def admin_detail(work: Work, order: repo.Order) -> AdminOrderResponse:
    """管理员详情不作为普通买家响应返回，避免多余字段意外泄露。"""
    value = await detail(work, order, admin=True)
    assert isinstance(value, AdminOrderResponse)
    return value
