"""从报价到落单和订单查询。支付、取消、履约与售后分别由对应业务服务处理。"""

from datetime import timedelta

from qihe.core.errors import conflict
from qihe.repositories import orders as repo
from qihe.repositories.base import identifier, insert, now
from qihe.schemas.checkout import OrderCreate
from qihe.schemas.common import OrderStatus, PageResponse, PaginationQuery
from qihe.schemas.orders import AdminOrderResponse, OrderResponse, OrderSummary
from qihe.services import addresses, cart, channel_scope, inventory, marketing, pricing, vouchers
from qihe.services import order_views as views
from qihe.services.context import Work


async def create(work: Work, body: OrderCreate) -> OrderResponse:
    """报价消费、批次占用、购物车扣减和幂等回执同事务完成；重试读取原单最新状态。"""
    receipt = await work.intent("createOrder", body)
    if receipt:
        return await get(work, receipt.resource)
    if work.runtime.config.mode == "DISABLED":
        raise conflict("当前未开放下单")
    app_id, merchant = (
        channel_scope.identity(work.runtime.config)
        if work.runtime.config.mode == "WECHAT"
        else (None, None)
    )
    calculation = await pricing.consume(work, body)
    address_secret = addresses.encode(work, body.address)
    order = await insert(
        work.db,
        repo.Order(
            shop=work.store.code,
            account_id=work.actor,
            number="Q" + identifier().upper(),
            client_request_id=str(work.request_id),
            quote_id=body.quote_token,
            mode=work.runtime.config.mode,
            wechat_app_id=app_id,
            wechat_merchant_id=merchant,
            subtotal_cents=calculation.subtotal,
            freight_cents=calculation.freight,
            total_cents=body.total_cents,
            item_count=sum(i.quantity for i in body.items),
            expires_at=now() + timedelta(minutes=30),
            groups=[g.model_dump() for g in calculation.groups],
            sale_evidence=vouchers.evidence(work, calculation),
            address_secret=address_secret,
            private_consent=body.private_consent,
            otc_consent=body.otc_consent,
        ),
    )
    if body.campaign_id:
        await marketing.reserve(work, body.campaign_id, order.id)
    for item in sorted(body.items, key=lambda line: line.sku_id):
        await inventory.reserve(
            work, order.id, calculation.selections[item.sku_id].sku, item.quantity
        )
    if body.from_cart:
        await cart.consume(work, body.items)
    await work.record("createOrder", order.id, body)
    return await views.detail(work, order)


async def list_orders(
    work: Work, page: PaginationQuery, status: OrderStatus | None, *, admin: bool = False
) -> PageResponse[OrderSummary]:
    """订单列表不泄露商品和送货详情，后台范围仍限定本店。"""
    rows, total = await repo.orders(
        work.db, work.store.code, None if admin else work.actor, status, page.offset, page.size
    )
    return page.response([views.summary(row) for row in rows], total)


async def get(work: Work, order_id: str) -> OrderResponse:
    """查单只查看已持久化状态，外部渠道核实由单独写操作触发。"""
    return await views.detail(work, await views.load(work, order_id, editing=False))


async def admin_get(work: Work, order_id: str) -> AdminOrderResponse:
    """可发货时才允许读取配送资料，并留下内部访问痕迹。"""
    row = await views.load(work, order_id, buyer=False, editing=False)
    result = await views.admin_detail(work, row)
    if result.delivery_address:
        await work.audit("readDeliveryAddress", row.id)
    return result
