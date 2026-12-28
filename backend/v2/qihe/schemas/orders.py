"""订单查询、渠道拉起参数、履约与工单。平台报文不直接返回客户端。"""

from typing import Literal
from uuid import UUID

from pydantic import AwareDatetime, Field, StrictBool

from qihe.schemas.checkout import Address, DeliveryGroup
from qihe.schemas.common import (
    Cents,
    Department,
    Input,
    Nonempty,
    OrderStatus,
    Output,
    PaymentMode,
    PaymentStatus,
    Reference,
    TicketKind,
    TicketStatus,
)
from qihe.schemas.fulfillment import DispatchLot, ReturnReceiptResponse

# 物流平台同步独立于本地出库状态，可单独重试。
type ShippingSync = Literal["NOT_REQUIRED", "PENDING", "SYNCED", "FAILED"]


class OrderSummary(Output):
    """订单列表永远不带品名、图片和收货资料。"""

    id: Reference
    order_no: Reference
    status: OrderStatus
    payment_status: PaymentStatus
    total_cents: Cents
    refunded_cents: Cents
    item_count: int
    created_at: AwareDatetime
    expires_at: AwareDatetime


class Shipment(Input):
    """物流登记按履约组匹配，拒绝重复或缺失组。"""

    department: Department
    carrier: Nonempty = Field(max_length=40)
    tracking_no: Reference


class ShipmentCreate(Input):
    """一次登记当前订单的所有履约组。"""

    shipments: list[Shipment] = Field(min_length=1, max_length=3)


class TicketCreate(Input):
    """买家提交本单某行的服务事项。"""

    sku_id: Reference
    kind: TicketKind
    description: Nonempty = Field(max_length=500)
    return_requested: StrictBool = False
    # 未传时维持整退。序列化省略内部零值，旧客户端重放的请求摘要保持不变。
    return_quantity: int = Field(default=0, strict=True, ge=1, le=99, exclude_if=lambda n: n == 0)


class TicketUpdate(Input):
    """答复与实际退款须通过不同动作处理。"""

    action: Literal["RESOLVE", "REJECT", "REFUND"]
    reply: Nonempty = Field(max_length=300)


class TicketResponse(Output):
    """工单进度与退款资金状态分别查询。"""

    id: Reference
    order_id: Reference
    sku_id: Reference
    kind: TicketKind
    status: TicketStatus
    description: str
    reply: str
    created_at: AwareDatetime
    return_requested: bool
    return_quantity: int
    refund_cents: Cents
    refund_verified: bool
    inspection: ReturnReceiptResponse | None


class OrderResponse(OrderSummary):
    """买家详情按本次声明裁剪，动作可用性由服务端重新推导。"""

    groups: list[DeliveryGroup]
    subtotal_cents: Cents
    freight_cents: Cents
    receiver_summary: str
    shipments: list[Shipment]
    tickets: list[TicketResponse]
    can_pay: bool
    can_cancel: bool
    can_confirm: bool
    can_request_service: bool
    hold_reason: str
    receipt_mode: PaymentMode
    merchant_trade_no: str
    shipping_sync: ShippingSync


class AdminOrderResponse(OrderResponse):
    """只有具备发货条件的运营订单才下发完整地址。"""

    delivery_address: Address | None
    can_ship: bool
    batch_numbers: list[str]
    revision: int
    internal_note: str
    dispatch_lots: list[DispatchLot]


class WechatPaymentArgs(Output):
    """对应微信原生 requestPayment 的签名字段。"""

    time_stamp: Nonempty
    nonce_str: Nonempty
    package: Nonempty
    sign_type: Literal["RSA"] = "RSA"
    pay_sign: Nonempty


class PaymentResponse(Output):
    """本机模拟和终态查询都不包含可调起微信的参数。"""

    order_id: Reference
    payment_id: Reference
    mode: PaymentMode
    status: PaymentStatus
    wechat: WechatPaymentArgs | None


class LocalPaymentUpdate(Input):
    """本地渠道结果仅由本地路由接受。"""

    outcome: Literal["SUCCESS", "CANCEL", "PENDING"]


class AuditEntry(Output):
    """用户可见的精简审计记录。"""

    id: Reference
    action: str
    resource_id: str
    operator: str = Field(max_length=64)
    change: str = Field(max_length=240)
    created_at: AwareDatetime
    request_id: UUID
