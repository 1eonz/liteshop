"""发货、微信发货同步与收货确认。外部重试只能补传物流，不能再次扣库存。"""

from qihe.core.errors import ApiError, conflict, invalid
from qihe.core.logistics import compact, package_key
from qihe.repositories import funds, orders
from qihe.repositories.base import now
from qihe.schemas.checkout import Address
from qihe.schemas.common import Department
from qihe.schemas.orders import AdminOrderResponse, OrderResponse, Shipment, ShipmentCreate
from qihe.services import channel_scope, inventory, notices, settlement
from qihe.services import order_views as views
from qihe.services.context import Work


async def _payment(work: Work, order: orders.Order) -> tuple[str, str]:
    """物流与收货必须按已核实支付的渠道流水查证。"""
    payment = await funds.payment(work.db, order.id)
    if not payment or payment.status != "SUCCESS" or not payment.transaction_id:
        raise conflict("原支付尚未核实")
    return payment.id, payment.transaction_id


async def sync(work: Work, order: orders.Order) -> None:
    """先读取微信现状，断网恢复时只重传未登记的物流，留下可观察的失败状态。"""
    channel_scope.require(work.runtime.config, order)
    if order.mode == "LOCAL" or order.shipping_sync == "SYNCED":
        return
    if order.status != "SHIPPED" or not order.shipped_at:
        raise conflict()
    reference, transaction = await _payment(work, order)
    payer = await settlement.payer(work, order)
    shipments = _stored_packages(order)
    phone_tail = Address.model_validate_json(work.security.open(order.address_secret)).phone[-4:]
    await work.reserve_channel("shipping", order.id)
    async with work.outside():
        try:
            delivery = await work.channel.delivery(transaction, payer, reference, shipments)
            if delivery.state == 1 and not delivery.reported:
                await work.channel.shipping(
                    transaction, payer, shipments, order.shipped_at, phone_tail
                )
                delivery = await work.channel.delivery(transaction, payer, reference, shipments)
            status = "SYNCED" if delivery.state in (2, 3, 4, 6) and delivery.matched else "PENDING"
        except ApiError:
            # 实物出库已确认，平台失败不能倒回库存或向客户端报告未发货。
            status = "FAILED"
    await views.load(work, order.id, buyer=False)
    channel_scope.require(work.runtime.config, order)
    if order.shipping_sync == "SYNCED" or order.status != "SHIPPED":
        return
    order.shipping_sync = status
    await work.audit("shipping" + order.shipping_sync.title(), order.id)


def _packages(shipments: list[Shipment], expected: set[Department]) -> list[Shipment]:
    """全部分组必须各有独立包裹。归一化比较后再写配送快照，校验失败不动出库记录。"""
    if len(shipments) != len(expected) or {s.department for s in shipments} != expected:
        raise invalid("shipments")
    packages = []
    seen: set[tuple[str, str]] = set()
    for shipment in shipments:
        key = package_key(shipment.carrier, shipment.tracking_no)
        if not all(key) or key in seen:
            raise invalid("shipments")
        seen.add(key)
        packages.append(
            shipment.model_copy(
                update={
                    "carrier": compact(shipment.carrier),
                    "tracking_no": compact(shipment.tracking_no),
                }
            )
        )
    return packages


def _stored_packages(order: orders.Order) -> list[Shipment]:
    """补传、确认前也复查历史包裹，防止升级前的重复运单被平台当成多个独立履约组。"""
    shipments = [Shipment.model_validate(s) for s in order.shipments]
    try:
        return _packages(shipments, {group.department for group in views.groups(order)})
    except ApiError as error:
        raise conflict("历史包裹信息不一致，请联系门店核对") from error


async def ship(work: Work, order_id: str, body: ShipmentCreate) -> AdminOrderResponse:
    """要求全部履约组恰好各登记一次，先落库出库，后调用平台同步。"""
    replay = await work.intent("shipOrder", body, order_id)
    order = await views.load(work, order_id, buyer=False)
    channel_scope.require(work.runtime.config, order)
    if replay:
        return await views.admin_detail(work, order)
    if order.status != "PAID" or order.payment_status != "SUCCESS":
        raise conflict("订单当前不能发货")
    await _payment(work, order)
    if any(
        t.kind == "REFUND"
        for t in await funds.tickets(work.db, order.shop, order_id=order.id, status="OPEN")
    ):
        raise conflict("请先处理退款申请")
    expected = {group.department for group in views.groups(order)}
    shipments = _packages(body.shipments, expected)
    check = await views.review(work, order, editing=True, age_required=False)
    check.require()
    await inventory.finish(work, check.allocations, shipping=True)
    order.shipments = [s.model_dump() for s in shipments]
    order.shipped_at = now()
    order.shipping_sync = "PENDING" if order.mode == "WECHAT" else "NOT_REQUIRED"
    await settlement.advance(work, order, "PAID", "SHIPPED")
    # 通知与首次出库同事务，平台重传物流时不会再产生新的发货通知。
    await notices.publish(work, [order.id], "SHIPMENT", order.id)
    await work.record("shipOrder", order.id, body, order_id)
    if order.mode == "WECHAT":
        await sync(work, order)
    return await views.admin_detail(work, order)


async def check_shipping(work: Work, order_id: str) -> AdminOrderResponse:
    """商家主动复核平台同步时不触碰任何批次数量。"""
    replay = await work.intent("checkShipping", resource=order_id)
    order = await views.load(work, order_id, buyer=False)
    channel_scope.require(work.runtime.config, order)
    if not replay:
        if order.status not in ("SHIPPED", "COMPLETED"):
            raise conflict()
        await sync(work, order)
        if not await work.intent("checkShipping", resource=order_id):
            await work.record("checkShipping", order.id, resource=order_id)
    return await views.admin_detail(work, order)


async def confirm(work: Work, order_id: str) -> OrderResponse:
    """仅本机模式支持直接确认；微信模式还须核实平台已经确认收货。"""
    replay = await work.intent("confirmReceipt", resource=order_id)
    order = await views.load(work, order_id)
    channel_scope.require(work.runtime.config, order)
    if not replay:
        if (
            order.status != "SHIPPED"
            or order.payment_status != "SUCCESS"
            or order.shipping_sync not in ("NOT_REQUIRED", "SYNCED")
            or await funds.needs_review(work.db, order.id)
        ):
            raise conflict("暂不满足确认收货条件")
        shipments = _stored_packages(order)
        if order.mode == "WECHAT":
            await work.reserve_channel("receipt", order.id)
            reference, transaction = await _payment(work, order)
            payer = await settlement.payer(work, order)
            async with work.outside():
                delivery = await work.channel.delivery(transaction, payer, reference, shipments)
            order = await views.load(work, order_id)
            channel_scope.require(work.runtime.config, order)
            if await work.intent("confirmReceipt", resource=order_id):
                return await views.detail(work, order)
            if (
                delivery.state not in (3, 4)
                or not delivery.matched
                or order.shipping_sync != "SYNCED"
                or await funds.needs_review(work.db, order.id)
            ):
                raise conflict("微信尚未确认收货，请稍后再查")
        await settlement.advance(work, order, "SHIPPED", "COMPLETED")
        await work.record("confirmReceipt", order.id, resource=order_id)
    return await views.detail(work, order)
