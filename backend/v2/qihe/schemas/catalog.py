"""商品目录、规格与库存运维。前台模型不包含批次明细。"""

from datetime import date

from pydantic import Field, StrictBool, field_validator

from qihe.schemas.common import (
    Cents,
    Department,
    Input,
    Nonempty,
    Output,
    Quantity,
    Reference,
    Revision,
)


class ProductSummary(Output):
    """搜索和分类页只看起步价及本次是否有可购规格。"""

    id: Reference
    department: Department
    title: Nonempty = Field(max_length=80)
    subtitle: Nonempty = Field(max_length=120)
    image_key: Reference
    price_cents: Cents
    available: bool


class Sku(Output):
    """移除过期、召回和锁定数量后的规格库存。"""

    id: Reference
    label: Nonempty = Field(max_length=80)
    price_cents: Cents
    available_stock: int = Field(ge=0)


class StockBatch(Output):
    """后台查看在库、占用和召回状态，不含召回正文。"""

    id: Reference
    lot_no: Reference
    expires_on: date
    physical: int
    locked: int
    recalled: bool


class AdminSku(Sku):
    """保留不可售批次供运营追溯。"""

    batches: list[StockBatch]


class ProductInfo(ProductSummary):
    """买家详情和商家详情共用的审核资料。"""

    description: str
    warning: str
    approval_no: str
    manufacturer: str
    instructions: str
    return_policy: str
    max_per_order: Quantity


class ProductResponse(ProductInfo):
    """可见商品详情必须有至少一个已定义规格。"""

    skus: list[Sku] = Field(min_length=1)


class AdminProductResponse(ProductInfo):
    """带库存和原版本的运营详情。"""

    published: bool
    revision: Revision
    skus: list[AdminSku]


class ProductUpdate(Input):
    """上下架只接受当前版本，库存独立操作。"""

    revision: Revision
    published: StrictBool


class StockCreate(Input):
    """新批号入库，日期按门店营业日处理。"""

    lot_no: Nonempty = Field(max_length=48)
    expires_on: date
    quantity: int = Field(ge=1, le=1000000, strict=True)

    @field_validator("expires_on", mode="before")
    @classmethod
    def calendar_date(cls, value: object) -> date:
        """只收 YYYY-MM-DD，不接受时间戳转换以免跨天。"""
        if not isinstance(value, str) or date.fromisoformat(value).isoformat() != value:
            raise ValueError("请使用完整日期")
        return date.fromisoformat(value)


class RecallCreate(Input):
    """召回原因由后台留档，不在审计接口展示。"""

    reason: Nonempty = Field(max_length=160)


class RecallResponse(Output):
    """召回只返回本店相关订单的内部引用。"""

    batch_id: Reference
    affected_orders: list[Reference]


class DashboardResponse(Output):
    """汇总只计当前店铺，资金以已核实金额为准。"""

    pending_shipment: int
    open_tickets: int
    low_stock: int
    paid_cents: Cents
    order_count: int
    active_products: int
