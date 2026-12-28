"""订单快照和按批次分配记录。后续下架、改价、地址修改均不回写原单。"""

from datetime import datetime

from sqlalchemy import CheckConstraint, ForeignKey, Index, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from qihe.models.base import Record


class Order(Record):
    """交易、资金、同步分别推进。商品快照只在服务按权限过滤后输出。"""

    __tablename__ = "orders"
    shop: Mapped[str] = mapped_column(ForeignKey("stores.code"))
    account_id: Mapped[str] = mapped_column(ForeignKey("accounts.id"))
    number: Mapped[str] = mapped_column(unique=True)
    quote_id: Mapped[str] = mapped_column(ForeignKey("quotes.id"), unique=True)
    client_request_id: Mapped[str]
    status: Mapped[str] = mapped_column(default="PENDING_PAYMENT")
    payment_status: Mapped[str] = mapped_column(default="UNPAID")
    mode: Mapped[str]
    # 仅保存建单时的微信公开身份。旧单无法证明归属时保持 NULL，不从新商户配置反推。
    wechat_app_id: Mapped[str | None]
    wechat_merchant_id: Mapped[str | None]
    revision: Mapped[int] = mapped_column(default=1)
    internal_note_secret: Mapped[str] = mapped_column(default="")
    subtotal_cents: Mapped[int]
    freight_cents: Mapped[int]
    total_cents: Mapped[int]
    # 核销时随退款事件同事务更新，列表只读摘要，不逐单查询流水。
    refunded_cents: Mapped[int] = mapped_column(default=0, server_default="0")
    item_count: Mapped[int]
    expires_at: Mapped[datetime]
    groups: Mapped[list[dict[str, object]]] = mapped_column(JSONB)
    # 凭证专用的建单时店名与批准资料。历史订单无依据时保留空值。
    sale_evidence: Mapped[dict[str, dict[str, str]] | None] = mapped_column(
        JSONB(none_as_null=True)
    )
    address_secret: Mapped[str]
    private_consent: Mapped[bool]
    otc_consent: Mapped[bool]
    shipments: Mapped[list[dict[str, object]]] = mapped_column(JSONB, default=list)
    shipping_sync: Mapped[str] = mapped_column(default="NOT_REQUIRED")
    shipped_at: Mapped[datetime | None]
    __table_args__ = (
        CheckConstraint("refunded_cents BETWEEN 0 AND total_cents"),
        UniqueConstraint("account_id", "client_request_id"),
        CheckConstraint("status IN ('PENDING_PAYMENT','PAID','SHIPPED','COMPLETED','CANCELLED')"),
        CheckConstraint(
            "payment_status IN ('UNPAID','PENDING','SUCCESS','CLOSED','REFUNDING','REFUNDED')"
        ),
        CheckConstraint("mode IN ('LOCAL','WECHAT','DISABLED')"),
        CheckConstraint(
            "subtotal_cents >= 0 AND freight_cents >= 0 AND total_cents = subtotal_cents + freight_cents"
        ),
        CheckConstraint("item_count > 0"),
        CheckConstraint("revision > 0"),
        Index("ix_orders_expire", "status", "expires_at"),
        Index("ix_orders_owner_time", "account_id", "created_at"),
        Index("ix_orders_shop_time", "shop", "created_at"),
    )


class Allocation(Record):
    """锁定后只能转为已出库或已释放，终态不删除以支持历史召回。"""

    __tablename__ = "allocations"
    order_id: Mapped[str] = mapped_column(ForeignKey("orders.id"))
    batch_id: Mapped[str] = mapped_column(ForeignKey("batches.id"), index=True)
    quantity: Mapped[int]
    state: Mapped[str] = mapped_column(default="RESERVED")
    __table_args__ = (
        UniqueConstraint("order_id", "batch_id"),
        CheckConstraint("quantity > 0"),
        CheckConstraint("state IN ('RESERVED','SHIPPED','RELEASED')"),
    )


class Adjustment(Record):
    """在原单保留版本化修改原因和改价前后单价，地址前值与原因仅以密文保存。"""

    __tablename__ = "order_adjustments"
    order_id: Mapped[str] = mapped_column(ForeignKey("orders.id"))
    actor: Mapped[str] = mapped_column(ForeignKey("accounts.id"))
    revision: Mapped[int]
    action: Mapped[str]
    reason_secret: Mapped[str]
    previous_address_secret: Mapped[str] = mapped_column(default="")
    sku_id: Mapped[str | None] = mapped_column(ForeignKey("skus.id"))
    previous_cents: Mapped[int | None]
    revised_cents: Mapped[int | None]
    __table_args__ = (
        UniqueConstraint("order_id", "revision"),
        CheckConstraint("action IN ('PRICE','ADDRESS','NOTE','CANCEL')"),
    )
