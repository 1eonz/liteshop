"""利润报表沿用订单的整数分，未知成本和利润用 null 与实际零值区分。"""

from datetime import datetime

from pydantic import Field, field_validator

from qihe.schemas.common import Cents, Input, Nonempty, Output, PageResponse, Reference, Revision


class CostUpdate(Input):
    """一次修改可仅登记整单物流、单个规格成本，或两者一起提交。"""

    revision: Revision
    reason: Nonempty = Field(max_length=200)
    shipping_cents: Cents | None = None
    sku_id: str = Field(default="", max_length=64)
    unit_cents: Cents | None = None

    @field_validator("shipping_cents", "unit_cents", mode="before")
    @classmethod
    def amount(cls, value: object) -> object:
        """未修改的金额必须省略，拒绝用空值覆盖已有历史资料。"""
        if value is None:
            raise ValueError("请省略未修改的金额")
        return value


class ProfitLine(Output):
    """按成交规格分摊原运费与实际物流成本，unitCents 仅代表手工指定的采购价。"""

    order_id: Reference
    order_no: Reference
    product_id: Reference
    sku_id: Reference
    title: str
    sku_label: str
    quantity: int
    returned: int
    paid_cents: int
    refunded_cents: int
    freight_cents: int
    shipping_cents: int | None
    cost_cents: int | None
    profit_cents: int | None
    unit_cents: int | None
    revision: Revision
    paid_at: datetime


class ProfitResponse(PageResponse[ProfitLine]):
    """合计覆盖全部筛选结果。任一行必要成本未核，整项利润留空。"""

    paid_cents: int
    refunded_cents: int
    freight_cents: int
    shipping_cents: int | None
    cost_cents: int | None
    profit_cents: int | None
    pending: int
