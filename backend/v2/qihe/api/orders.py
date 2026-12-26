"""买家查单、发起支付和服务，以及独立于业务会话的微信通知。"""

from fastapi import APIRouter, Request, Response

from qihe.api.dependencies import Buyer, Identifier, Page, runtime
from qihe.core.errors import invalid
from qihe.schemas.common import OrderStatus, PageResponse, Success
from qihe.schemas.orders import (
    LocalPaymentUpdate,
    OrderResponse,
    OrderSummary,
    PaymentResponse,
    TicketCreate,
    TicketResponse,
)
from qihe.services import orders, payments, settlement, shipping, tickets

router = APIRouter()
local_router = APIRouter()


@router.get("/orders", operation_id="listOrders")
async def list_orders(
    work: Buyer, page: Page, status: OrderStatus | None = None
) -> Success[PageResponse[OrderSummary]]:
    """查询本人订单摘要。"""
    return work.success(await orders.list_orders(work, page, status))


@router.get("/orders/{orderId}", operation_id="getOrder")
async def get_order(work: Buyer, orderId: Identifier) -> Success[OrderResponse]:
    """查询原订单及服务进度。"""
    return work.success(await orders.get(work, orderId))


@router.post("/orders/{orderId}/cancellations", operation_id="cancelOrder")
async def cancel_order(work: Buyer, orderId: Identifier) -> Success[OrderResponse]:
    """确认未收款后取消。"""
    return work.success(await payments.cancel(work, orderId))


@router.post("/orders/{orderId}/payments", operation_id="startPayment")
async def start_payment(work: Buyer, orderId: Identifier) -> Success[PaymentResponse]:
    """创建或恢复原支付尝试。"""
    return work.success(await payments.start(work, orderId))


@router.post("/orders/{orderId}/payment-checks", operation_id="checkPayment")
async def check_payment(work: Buyer, orderId: Identifier) -> Success[OrderResponse]:
    """按原渠道核对付款或退款状态。"""
    return work.success(await payments.check(work, orderId))


@local_router.post("/local/payments/{paymentId}/results", operation_id="simulatePayment")
async def simulate(
    work: Buyer, paymentId: Identifier, body: LocalPaymentUpdate
) -> Success[OrderResponse]:
    """本机模拟支付结果，真实模式不挂载本路由。"""
    return work.success(await payments.simulate(work, paymentId, body))


@router.post("/orders/{orderId}/receipts", operation_id="confirmReceipt")
async def confirm_receipt(work: Buyer, orderId: Identifier) -> Success[OrderResponse]:
    """确认本单交付完成。"""
    return work.success(await shipping.confirm(work, orderId))


@router.post("/orders/{orderId}/tickets", operation_id="createTicket")
async def create_ticket(
    work: Buyer, orderId: Identifier, body: TicketCreate
) -> Success[TicketResponse]:
    """关联原订单行发起服务。"""
    return work.success(await tickets.create(work, orderId, body))


@router.post("/payments/wechat/callback", operation_id="wechatCallback")
async def callback(request: Request) -> Response:
    """仅验签原始字节，不采用前端转述的结果，持久化成功后回复微信。"""
    if request.headers.get("content-type", "").split(";")[0].strip() != "application/json":
        raise invalid()
    body = await request.body()
    if not body or len(body) > 65536:
        raise invalid()
    await settlement.callback(runtime(request), dict(request.headers), body)
    return Response(status_code=200)
