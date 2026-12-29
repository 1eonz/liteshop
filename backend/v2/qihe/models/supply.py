"""门店进货与分仓库存。主仓沿用原批次，备货仓共享同一批号的到期及召回状态。"""

from sqlalchemy import CheckConstraint, ForeignKey, Index, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from qihe.models.base import Record


class Supplier(Record):
    """供应商档案独立于买家与员工，联系人、电话、地址与备注仅存密文。"""

    __tablename__ = "suppliers"
    shop: Mapped[str] = mapped_column(ForeignKey("stores.code"))
    name: Mapped[str]
    details_secret: Mapped[str]
    active: Mapped[bool] = mapped_column(default=True)
    revision: Mapped[int] = mapped_column(default=1)
    __table_args__ = (UniqueConstraint("shop", "name"), CheckConstraint("revision > 0"))


class Warehouse(Record):
    """仅保存备货仓，主仓始终为 MAIN，不能改名或停用。"""

    __tablename__ = "warehouses"
    shop: Mapped[str] = mapped_column(ForeignKey("stores.code"))
    name: Mapped[str]
    active: Mapped[bool] = mapped_column(default=True)
    revision: Mapped[int] = mapped_column(default=1)
    __table_args__ = (UniqueConstraint("shop", "name"), CheckConstraint("revision > 0"))


class WarehouseStock(Record):
    """分仓只计实物，不参加接单和自动分配。调回主仓后再按原资格可售。"""

    __tablename__ = "warehouse_stocks"
    warehouse_id: Mapped[str] = mapped_column(ForeignKey("warehouses.id"))
    batch_id: Mapped[str] = mapped_column(ForeignKey("batches.id"), index=True)
    physical: Mapped[int]
    __table_args__ = (
        UniqueConstraint("warehouse_id", "batch_id"),
        CheckConstraint("physical BETWEEN 0 AND 1000000"),
    )


class Purchase(Record):
    """一张采购单对应一个规格和一次实收批次。名称与单价为采购发生时的快照。"""

    __tablename__ = "purchases"
    shop: Mapped[str] = mapped_column(ForeignKey("stores.code"))
    supplier_id: Mapped[str] = mapped_column(ForeignKey("suppliers.id"))
    supplier_name: Mapped[str]
    sku_id: Mapped[str] = mapped_column(ForeignKey("skus.id"))
    title: Mapped[str]
    sku_label: Mapped[str]
    quantity: Mapped[int]
    unit_cents: Mapped[int]
    status: Mapped[str] = mapped_column(default="PENDING")
    batch_id: Mapped[str | None] = mapped_column(ForeignKey("batches.id"), unique=True)
    returned: Mapped[int] = mapped_column(default=0)
    revision: Mapped[int] = mapped_column(default=1)
    cancel_secret: Mapped[str] = mapped_column(default="")
    __table_args__ = (
        CheckConstraint("quantity BETWEEN 1 AND 1000000 AND unit_cents > 0 AND revision > 0"),
        CheckConstraint("returned BETWEEN 0 AND quantity"),
        CheckConstraint(
            "(status IN ('PENDING','CANCELLED') AND batch_id IS NULL AND returned=0) OR "
            "(status='RECEIVED' AND batch_id IS NOT NULL AND returned<quantity) OR "
            "(status='RETURNED' AND batch_id IS NOT NULL AND returned=quantity)"
        ),
        Index("ix_purchase_shop_time", "shop", "created_at"),
    )


class StockMove(Record):
    """调拨源仓结余与目标仓变化同事务登记，目标仓按调拨量等量增加。"""

    __tablename__ = "stock_moves"
    shop: Mapped[str] = mapped_column(ForeignKey("stores.code"))
    batch_id: Mapped[str] = mapped_column(ForeignKey("batches.id"))
    warehouse_id: Mapped[str | None] = mapped_column(ForeignKey("warehouses.id"))
    target_id: Mapped[str | None] = mapped_column(ForeignKey("warehouses.id"))
    action: Mapped[str]
    quantity: Mapped[int]
    before: Mapped[int]
    after: Mapped[int]
    actor_id: Mapped[str] = mapped_column(ForeignKey("accounts.id"))
    request_id: Mapped[str]
    reason_secret: Mapped[str]
    __table_args__ = (
        CheckConstraint("action IN ('COUNT','TRANSFER','RECEIVE','RETURN')"),
        CheckConstraint("quantity >= 0 AND before >= 0 AND after >= 0"),
        Index("ix_moves_batch_time", "shop", "batch_id", "created_at"),
    )
