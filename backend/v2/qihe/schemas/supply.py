"""采购、分仓与盘点契约。商品名称、进价快照与仓位结余以本店数据库为准。"""

from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import Field, StrictBool, field_validator

from qihe.schemas.common import Input, Nonempty, Output, PageResponse, Reference, Revision

# 采购和分仓按实物件数计，不套用零售每笔限购 99 件。
type Units = Annotated[int, Field(strict=True, ge=0, le=1_000_000)]
type PurchaseStatus = Literal["PENDING", "CANCELLED", "RECEIVED", "RETURNED"]
type MoveAction = Literal["COUNT", "TRANSFER", "RECEIVE", "RETURN"]


class SupplyUpdate(Input):
    """无 id 表示创建，有 id 须携带旧版号。仓库不接受联系人资料。"""

    kind: Literal["SUPPLIER", "WAREHOUSE"]
    name: Nonempty = Field(max_length=80)
    id: str = Field(default="", max_length=64)
    # 缺省值零仅供新建，显式传入的修订号必须为正。
    revision: int = Field(default=0, strict=True, ge=1)
    active: StrictBool = True
    contact: str = Field(default="", max_length=40)
    phone: str = Field(default="", max_length=32)
    address: str = Field(default="", max_length=200)
    note: str = Field(default="", max_length=200)


class Warehouse(Output):
    """本店可选仓位，主仓编码固定为 MAIN。"""

    id: str
    name: str
    active: bool
    revision: Revision


class Supplier(Warehouse):
    """仅向有本店管理权的操作者返回完整联系方式。"""

    contact: str
    phone: str
    address: str
    note: str


class SupplyResponse(Output):
    """采购与调拨筛选所需的本店档案，仓配岗位供应商集合为空。"""

    suppliers: list[Supplier]
    warehouses: list[Warehouse]


class PurchaseCreate(Input):
    """采购一项规格，单价为整数分，数量为实际件数。"""

    supplier_id: Reference
    sku_id: Reference
    quantity: int = Field(strict=True, ge=1, le=1_000_000)
    unit_cents: int = Field(strict=True, ge=1, le=2_147_483_647)


class PurchaseUpdate(Input):
    """实收需填写批号和到期日，采购退回需填写本次件数和原因。"""

    action: Literal["RECEIVE", "CANCEL", "RETURN"]
    revision: Revision
    lot_no: str = Field(default="", max_length=48)
    expires_on: date | None = None
    # 退货数量必须是正整数；取消和收货时省略。
    quantity: int = Field(default=0, strict=True, ge=1, le=1_000_000)
    reason: str = Field(default="", max_length=200)

    @field_validator("expires_on", mode="before")
    @classmethod
    def calendar_date(cls, value: object) -> date:
        """效期只收门店营业日，拒绝时戳和带时区的瞬间。"""
        if not isinstance(value, str) or date.fromisoformat(value).isoformat() != value:
            raise ValueError("请使用完整日期")
        return date.fromisoformat(value)


class PurchaseResponse(Output):
    """采购单状态与累计采购退回量。未入库前批次信息空缺。"""

    id: Reference
    supplier_id: str
    supplier_name: str
    sku_id: Reference
    title: str
    sku_label: str
    quantity: int
    unit_cents: int
    status: PurchaseStatus
    returned: int
    batch_id: str
    lot_no: str
    expires_on: date | None
    revision: Revision
    created_at: datetime


class StockMoveCreate(Input):
    """盘点 quantity 表示实数，调拨表示移出量。expected 为提交前看到的源仓实物量。"""

    batch_id: Reference
    warehouse_id: Reference
    action: Literal["COUNT", "TRANSFER"]
    quantity: Units
    expected: Units
    reason: Nonempty = Field(max_length=200)
    target_id: str = Field(default="", max_length=64)


class StockMove(Output):
    """批次流水。主仓用 MAIN 表示，非调拨流水的目标仓为空串。"""

    id: Reference
    batch_id: Reference
    warehouse_id: Reference
    target_id: str
    action: MoveAction
    quantity: int
    before: int
    after: int
    actor_id: Reference
    reason: str
    created_at: datetime


class WarehouseBalance(Output):
    """备货仓不参加预占，locked 恒为零。"""

    warehouse_id: Reference
    physical: int
    locked: int


class StockMovesResponse(PageResponse[StockMove]):
    """本批各仓当前余额与最新在前的流水页。"""

    balances: list[WarehouseBalance]
