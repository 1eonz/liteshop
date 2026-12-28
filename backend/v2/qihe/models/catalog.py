"""商品、规格与批次库存。批次是锁定、出库与召回追溯的最小单位。"""

from datetime import date

from sqlalchemy import CheckConstraint, ForeignKey, Index, UniqueConstraint, text
from sqlalchemy.orm import Mapped, mapped_column, query_expression, relationship

from qihe.models.base import Record


class Category(Record):
    """分类仅调整展示层级，归属门店和监管类目一经创建不可变。"""

    __tablename__ = "categories"
    shop: Mapped[str] = mapped_column(ForeignKey("stores.code"), index=True)
    name: Mapped[str]
    department: Mapped[str]
    position: Mapped[int]
    active: Mapped[bool] = mapped_column(default=True)
    revision: Mapped[int] = mapped_column(default=1)
    __table_args__ = (
        CheckConstraint("department IN ('DAILY','PRIVATE','OTC')"),
        CheckConstraint("revision > 0 AND position BETWEEN 0 AND 9999"),
    )


class Artwork(Record):
    """服务端解码并归一化的商品素材，按店铺和类目选择，不开放按路径直读。"""

    __tablename__ = "artworks"
    shop: Mapped[str] = mapped_column(ForeignKey("stores.code"))
    department: Mapped[str]
    image_data: Mapped[str]
    active: Mapped[bool] = mapped_column(default=True)
    __table_args__ = (
        CheckConstraint("department IN ('DAILY','PRIVATE','OTC')"),
        CheckConstraint("length(image_data) BETWEEN 4 AND 32768"),
        Index("ix_artwork_shop", "shop", "active", "department", "created_at"),
    )


class Product(Record):
    """只开放已审核的三类商品。发布和库存条件变化都递增版本以令旧报价失效。"""

    __tablename__ = "products"
    shop: Mapped[str] = mapped_column(ForeignKey("stores.code"), index=True)
    department: Mapped[str]
    position: Mapped[int]
    category_id: Mapped[str | None] = mapped_column(ForeignKey("categories.id"), index=True)
    editor_id: Mapped[str | None] = mapped_column(ForeignKey("accounts.id"))
    archived: Mapped[bool] = mapped_column(default=False)
    title: Mapped[str]
    subtitle: Mapped[str]
    image_key: Mapped[str]
    # 只在读取商品时投影，避免复制二进制到每份商品或订单快照。
    image_data: Mapped[str | None] = query_expression()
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
        CheckConstraint("NOT (archived AND published)"),
    )


class Sku(Record):
    """价格以整数分保存，商品下不同规格共享单笔数量上限。"""

    __tablename__ = "skus"
    product_id: Mapped[str] = mapped_column(ForeignKey("products.id"), index=True)
    position: Mapped[int]
    label: Mapped[str]
    price_cents: Mapped[int]
    weight_grams: Mapped[int | None]
    low_stock_threshold: Mapped[int] = mapped_column(default=5)
    batches: Mapped[list["Batch"]] = relationship(
        lazy="raise", order_by="(Batch.expires_on, Batch.id)"
    )
    __table_args__ = (
        CheckConstraint("price_cents >= 0"),
        CheckConstraint("weight_grams BETWEEN 1 AND 1000000"),
        CheckConstraint("low_stock_threshold BETWEEN 0 AND 1000000"),
    )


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


class InventoryEntry(Record):
    """逐批次库存流水，保存当时商品和规格名称；空订单号只用于入库、召回等操作。"""

    __tablename__ = "inventory_entries"
    shop: Mapped[str] = mapped_column(ForeignKey("stores.code"))
    product_id: Mapped[str] = mapped_column(ForeignKey("products.id"))
    sku_id: Mapped[str] = mapped_column(ForeignKey("skus.id"))
    batch_id: Mapped[str] = mapped_column(ForeignKey("batches.id"))
    order_id: Mapped[str | None] = mapped_column(ForeignKey("orders.id"))
    # 原出库仍按订单和批次唯一。逆向调账按本次实收工单唯一，以便分次从同一批退货。
    ticket_id: Mapped[str | None] = mapped_column(ForeignKey("tickets.id"))
    request_id: Mapped[str]
    title: Mapped[str]
    sku_label: Mapped[str]
    lot_no: Mapped[str]
    kind: Mapped[str]
    quantity: Mapped[int]
    physical_delta: Mapped[int]
    locked_delta: Mapped[int]
    physical: Mapped[int]
    locked: Mapped[int]
    __table_args__ = (
        Index(
            "uq_stock_forward",
            "batch_id",
            "order_id",
            "kind",
            unique=True,
            postgresql_where=text("ticket_id IS NULL"),
        ),
        UniqueConstraint("batch_id", "ticket_id", "kind", name="uq_stock_ticket"),
        CheckConstraint("quantity >= 0 AND physical >= locked AND locked >= 0"),
        Index("ix_inventory_shop_time", "shop", "created_at"),
        Index("ix_inventory_shop_sku", "shop", "sku_id", "created_at"),
        Index("ix_inventory_shop_order", "shop", "order_id", "created_at"),
    )
