"""商品目录、规格与库存运维。前台模型不包含批次明细。"""

from datetime import date

from pydantic import Field, StrictBool, field_validator

from qihe.schemas.common import (
    Cents,
    Department,
    Input,
    Nonempty,
    Output,
    PageResponse,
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
    # 随包素材为 None，仍省略该字段。明确命中的日用上传图用空字符串通知当前页复用。
    image_data: str | None = Field(
        default=None, max_length=32768, exclude_if=lambda value: value is None
    )
    category_id: str = Field(max_length=64)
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
    # 旧库缺称重依据时不下发该键，不以 0 克冒充实重。
    weight_grams: int | None = Field(
        default=None, ge=1, le=1000000, exclude_if=lambda value: value is None
    )
    low_stock_threshold: int = Field(ge=0, le=1000000)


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
    archived: bool
    requires_other_reviewer: bool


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


class CategoryCreate(Input):
    """展示分类的门店归属由会话指定，监管类目仅创建时确定。"""

    name: str = Field(min_length=1, max_length=32)
    department: Department
    position: int = Field(strict=True, ge=0, le=9999)


class CategoryUpdate(Input):
    """调整分组名称、显示顺序和状态，禁止跨监管类目迁移。"""

    name: str = Field(min_length=1, max_length=32)
    position: int = Field(strict=True, ge=0, le=9999)
    revision: Revision
    active: StrictBool


class CategoryResponse(Output):
    """仅含当前门店的分类展示信息及修订号。"""

    id: Reference
    name: str
    department: Department
    position: int
    revision: Revision
    active: bool


class CategoryListResponse(Output):
    """每店最多一百项，后台一次读取，含停用分类。"""

    items: list[CategoryResponse]


class ProductsResponse(PageResponse[ProductSummary]):
    """公开货架按声明与资格补充当前可见的展示分类。"""

    categories: list[CategoryResponse]


class SkuDraft(Input):
    """新增规格省略 id，旧规格提交原编号，重量以克、价格以分、预警以件。"""

    id: Reference = ""
    label: str = Field(min_length=1, max_length=80)
    price_cents: int = Field(strict=True, ge=1, le=2147483647)
    weight_grams: int = Field(strict=True, ge=1, le=1000000)
    low_stock_threshold: int = Field(strict=True, ge=0, le=1000000)


class ProductCreate(Input):
    """商品资料与完整规格；新建后维持下架，库存通过单独进货动作录入。"""

    department: Department
    category_id: str = Field(max_length=64)
    title: str = Field(min_length=1, max_length=80)
    subtitle: str = Field(min_length=1, max_length=120)
    image_key: Reference
    description: str = Field(min_length=1, max_length=2000)
    warning: str = Field(max_length=1000)
    approval_no: str = Field(max_length=100)
    manufacturer: str = Field(max_length=160)
    instructions: str = Field(max_length=6000)
    return_policy: str = Field(min_length=1, max_length=500)
    max_per_order: Quantity
    skus: list[SkuDraft] = Field(min_length=1, max_length=50)


class ProductDraftUpdate(ProductCreate):
    """以读取时的修订号覆盖下架资料，不更新历史订单快照。"""

    revision: Revision


class ProductArchiveUpdate(Input):
    """只改变归档状态，不影响已有批次、订单与售后依据。"""

    revision: Revision
    archived: StrictBool
