"""商品、规格与批次库存。批次是锁定、出库与召回追溯的最小单位。"""

from datetime import date

from sqlalchemy import CheckConstraint, ForeignKey, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from qihe.models.base import Record


class Product(Record):
    """只开放已审核的三类商品。发布和库存条件变化都递增版本以令旧报价失效。"""

    __tablename__ = "products"
    shop: Mapped[str] = mapped_column(ForeignKey("stores.code"), index=True)
    department: Mapped[str]
    position: Mapped[int]
    title: Mapped[str]
    subtitle: Mapped[str]
    image_key: Mapped[str]
    description: Mapped[str]
    warning: Mapped[str]
    approval_no: Mapped[str]
    manufacturer: Mapped[str]
    instructions: Mapped[str]
    return_policy: Mapped[str]
    max_per_order: Mapped[int]
    published: Mapped[bool] = mapped_column(default=True)
    revision: Mapped[int] = mapped_column(default=1)
    # 禁止隐式懒加载在异步请求中发起未预期的查询。
    skus: Mapped[list["Sku"]] = relationship(lazy="raise", order_by="Sku.position")
    __table_args__ = (
        CheckConstraint("department IN ('DAILY','PRIVATE','OTC')"),
        CheckConstraint("max_per_order BETWEEN 1 AND 99"),
        CheckConstraint("revision > 0"),
    )


class Sku(Record):
    """价格以整数分保存，商品下不同规格共享单笔数量上限。"""

    __tablename__ = "skus"
    product_id: Mapped[str] = mapped_column(ForeignKey("products.id"), index=True)
    position: Mapped[int]
    label: Mapped[str]
    price_cents: Mapped[int]
    batches: Mapped[list["Batch"]] = relationship(
        lazy="raise", order_by="(Batch.expires_on, Batch.id)"
    )
    __table_args__ = (CheckConstraint("price_cents >= 0"),)


class Batch(Record):
    """过期、临期或召回批次保留原有实物与占用，以便按原订单释放并追查。"""

    __tablename__ = "batches"
    sku_id: Mapped[str] = mapped_column(ForeignKey("skus.id"))
    lot_no: Mapped[str]
    expires_on: Mapped[date]
    physical: Mapped[int]
    locked: Mapped[int] = mapped_column(default=0)
    recalled: Mapped[bool] = mapped_column(default=False)
    recall_reason_secret: Mapped[str] = mapped_column(default="")
    __table_args__ = (
        UniqueConstraint("sku_id", "lot_no"),
        CheckConstraint("physical >= locked AND locked >= 0"),
    )
