"""站内服务通知、非税务销售凭证及商家经营跟进参数。无配送电话、地址或外部凭据。"""

from typing import Literal, Self

from pydantic import AwareDatetime, Field, StrictBool, model_validator

from qihe.schemas.common import Cents, Input, Output, Quantity, Reference, Revision

type DeliveryState = Literal["DISABLED", "SIMULATED", "FAILED", "PENDING"]
type NoticeKind = Literal["RECALL", "SHIPMENT", "REFUND", "SERVICE"]
type CareKind = Literal["PHARMACY", "FOLLOW_UP", "RETRY"]
type FollowUp = Literal["UNREACHED", "CONTACTED", "DISPOSED"]


class NotificationUpdate(Input):
    """完整替换双渠道选择。拒绝隐式布尔转换和覆盖旧版本。"""

    subscribe: StrictBool
    sms: StrictBool
    revision: Revision


class ServiceNotice(Output):
    """只投影事件种类、原单号、时间和各渠道状态。批次仅商家跟进可见。"""

    id: Reference
    order_id: Reference
    kind: NoticeKind
    created_at: AwareDatetime
    subscription_state: DeliveryState
    sms_state: DeliveryState
    batch_id: str = Field(default="", exclude_if=lambda value: not value)


class NotificationsResponse(Output):
    """个人授权和当前店最近五十次服务事件。"""

    subscribe: bool
    sms: bool
    revision: Revision
    list: list[ServiceNotice]


class VoucherLine(Output):
    """建单时的条目及实际出库批号，缺失的历史资料保持为空。"""

    title: str
    label: str
    quantity: Quantity
    unit_cents: Cents
    lots: list[str]
    approval_no: str
    manufacturer: str


class VoucherResponse(Output):
    """原单对应的实际到账、累计核销与批次依据。"""

    order_no: Reference
    shop_name: str
    paid_at: AwareDatetime
    paid_cents: Cents
    refunded_cents: Cents
    lines: list[VoucherLine]


class CareCreate(Input):
    """药学登记不带通知号。召回跟进和渠道重试必须指向本单原通知。"""

    kind: CareKind
    note: str = Field(min_length=1, max_length=300)
    notice_id: Reference = ""
    outcome: FollowUp | None = None

    @model_validator(mode="after")
    def applicable_fields(self) -> Self:
        """按动作拒绝无关字段，未触达与已处置不允许用无结果的备注代替。"""
        fields = self.model_fields_set - {"kind", "note"}
        required = {
            "PHARMACY": set(),
            "RETRY": {"notice_id"},
            "FOLLOW_UP": {"notice_id", "outcome"},
        }
        if required[self.kind] != fields or (self.kind == "FOLLOW_UP" and self.outcome is None):
            raise ValueError("请按操作提供通知与跟进结果")
        return self


class CareRecord(Output):
    """商家可见的只读处理记录，时间和操作人均由服务器填写。"""

    id: Reference
    kind: CareKind
    note: str
    notice_id: str
    actor_id: Reference
    outcome: FollowUp | Literal["NOT_APPLICABLE"]
    created_at: AwareDatetime


class OrderCareResponse(Output):
    """仅展示一张原单的凭证、经营记录及已发生的通知。"""

    order_id: Reference
    voucher: VoucherResponse | None
    records: list[CareRecord]
    notices: list[ServiceNotice]
