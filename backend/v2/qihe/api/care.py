"""个人通知和凭证、门店经营跟进接口，按当前身份和原单归属分别鉴权。"""

from fastapi import APIRouter

from qihe.api.dependencies import Admin, Buyer, Identifier
from qihe.schemas.care import (
    CareCreate,
    NotificationsResponse,
    NotificationUpdate,
    OrderCareResponse,
    VoucherResponse,
)
from qihe.schemas.common import Success
from qihe.services import care, notices, vouchers

router = APIRouter()


@router.get("/notifications", operation_id="getNotifications")
async def notifications(work: Buyer) -> Success[NotificationsResponse]:
    """读取本人在当前店的渠道偏好和中性服务通知。"""
    return work.success(await notices.inbox(work))


@router.put("/notifications", operation_id="updateNotifications")
async def change_notifications(
    work: Buyer, body: NotificationUpdate
) -> Success[NotificationsResponse]:
    """明确开启、拒绝或撤回服务通知。"""
    return work.success(await notices.update(work, body))


@router.get("/orders/{orderId}/voucher", operation_id="getVoucher")
async def voucher(work: Buyer, orderId: Identifier) -> Success[VoucherResponse]:
    """查看原单销售凭证，沿用本人身份与临时声明。"""
    return work.success(await vouchers.buyer_voucher(work, orderId))


@router.get("/admin/orders/{orderId}/care", operation_id="getOrderCare")
async def order_care(work: Admin, orderId: Identifier) -> Success[OrderCareResponse]:
    """按单查询本店经营服务和召回历史。"""
    return work.success(await care.detail(work, orderId))


@router.post("/admin/orders/{orderId}/care", operation_id="recordOrderCare")
async def record_care(
    work: Admin, orderId: Identifier, body: CareCreate
) -> Success[OrderCareResponse]:
    """登记服务事实或补查原单通知，不向外部发送资料。"""
    return work.success(await care.record(work, orderId, body))
