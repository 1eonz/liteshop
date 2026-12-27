"""本店七日统计、核实收款及退款标准行和差异核对。日期为东八区记账日。"""

from datetime import date
from typing import Literal

from pydantic import AwareDatetime, Field, field_validator

from qihe.schemas.common import Cents, Input, Output, Reference

type FundKind = Literal["CHARGE", "REFUND"]
type Reason = Literal["LOCAL_ONLY", "CHANNEL_ONLY", "AMOUNT", "CHANNEL_ID", "REVIEW"]


class ReportDay(Output):
    """核实当日的有效订单笔数及收退款，退款按自身核实时点统计。"""

    day: date
    order_count: int
    paid_cents: int = Field(ge=0, le=9007199254740991)
    refund_cents: int = Field(ge=0, le=9007199254740991)


class ReportProduct(Output):
    """按销售件数和商品小计排序的原单快照，金额不含运费。"""

    product_id: Reference
    title: str
    quantity: int
    subtotal_cents: int = Field(ge=0, le=9007199254740991)


class ReportResponse(Output):
    """近期销售趋势和至多十个商品。"""

    days: list[ReportDay]
    products: list[ReportProduct]


class StatementLine(Input):
    """商户已拆分到单店的渠道标准行，不接收原始账单和买家资料。"""

    kind: FundKind
    reference: Reference
    channel_id: str = Field(min_length=1, max_length=96)
    amount_cents: int = Field(strict=True, ge=1, le=2147483647)


class BookEntry(StatementLine, Output):
    """本地核实流水，异常收款仍需留存，不能自动冲抵。"""

    order_id: Reference
    recorded_at: AwareDatetime
    needs_review: bool


class StatementCreate(Input):
    """按本店完整记账日核对，不允许分批覆盖当日结果。"""

    day: date
    entries: list[StatementLine] = Field(max_length=5000)

    @field_validator("day", mode="before")
    @classmethod
    def day_only(cls, value: object) -> date:
        """只接受日期，不以时间戳隐式换日。"""
        if not isinstance(value, str) or date.fromisoformat(value).isoformat() != value:
            raise ValueError("请使用完整日期")
        return date.fromisoformat(value)


class FundMismatch(Output):
    """差异仅给出方向、单号、原因和两侧金额。缺失方金额为空。"""

    kind: FundKind
    reference: Reference
    reason: Reason
    local_cents: Cents | None
    channel_cents: Cents | None


class StatementResponse(Output):
    """每次比较独立留存，结果用于人工复查。"""

    id: Reference
    day: date
    created_at: AwareDatetime
    matched: int
    local_count: int
    channel_count: int
    differences: list[FundMismatch]
