"""渠道支付尝试、服务工单与原路整单退款明细，均可按订单对账。"""

from datetime import date, datetime

from sqlalchemy import CheckConstraint, ForeignKey, Index, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from qihe.models.base import Record


class Payment(Record):
    """主键同时作为商户支付单号，一次尝试先落库再接触渠道，流水号全局唯一。"""

    __tablename__ = "payments"
    order_id: Mapped[str] = mapped_column(ForeignKey("orders.id"), index=True)
    status: Mapped[str] = mapped_column(default="PENDING")
    transaction_id: Mapped[str | None] = mapped_column(unique=True)
    prepay_secret: Mapped[str] = mapped_column(default="")
    delayed: Mapped[bool] = mapped_column(default=False)
    # 已经提交过预下单但丢失响应时，必须按同一单号先查证。
    submitted: Mapped[bool] = mapped_column(default=False)
    __table_args__ = (
        CheckConstraint("status IN ('PENDING','SUCCESS','CLOSED','REFUNDING','REFUNDED')"),
        Index(
            "uq_active_payment",
            "order_id",
            unique=True,
            postgresql_where=text("status <> 'CLOSED'"),
        ),
    )


class Charge(Record):
    """每笔核实的到账流水都需保存。迟到且与新支付冲突的款项进入人工核对，不覆盖正常流水。"""

    __tablename__ = "charges"
    order_id: Mapped[str] = mapped_column(ForeignKey("orders.id"), index=True)
    payment_id: Mapped[str] = mapped_column(ForeignKey("payments.id"))
    transaction_id: Mapped[str] = mapped_column(unique=True)
    amount_cents: Mapped[int]
    needs_review: Mapped[bool]
    __table_args__ = (CheckConstraint("amount_cents > 0"),)


class LateRefund(Record):
    """已取消订单的唯一迟到款自动退回。该事件不依赖人工工单，也不触碰已释放的分配。"""

    __tablename__ = "late_refunds"
    payment_id: Mapped[str] = mapped_column(ForeignKey("payments.id"), unique=True)
    amount_cents: Mapped[int]
    channel_id: Mapped[str | None] = mapped_column(unique=True)
    verified: Mapped[bool] = mapped_column(default=False)
    verified_at: Mapped[datetime | None]
    __table_args__ = (CheckConstraint("amount_cents > 0"),)


class Ticket(Record):
    """工单只引用原单内的规格，正文与答复独立加密，避免进入日志和统计。"""

    __tablename__ = "tickets"
    shop: Mapped[str] = mapped_column(ForeignKey("stores.code"))
    order_id: Mapped[str] = mapped_column(ForeignKey("orders.id"), index=True)
    sku_id: Mapped[str] = mapped_column(ForeignKey("skus.id"))
    kind: Mapped[str]
    status: Mapped[str] = mapped_column(default="OPEN")
    description_secret: Mapped[str]
    reply_secret: Mapped[str] = mapped_column(default="")
    return_requested: Mapped[bool] = mapped_column(default=False)
    inspection: Mapped["ReturnReceipt | None"] = relationship(lazy="selectin")
    __table_args__ = (
        CheckConstraint("kind IN ('SERVICE','QUALITY','REFUND')"),
        CheckConstraint("status IN ('OPEN','RESOLVED','REJECTED')"),
        Index("ix_ticket_shop_time", "shop", "created_at"),
        Index(
            "uq_open_refund",
            "order_id",
            unique=True,
            postgresql_where=text("kind = 'REFUND' AND status = 'OPEN'"),
        ),
    )


class Refund(Record):
    """支付单与退款单一一对应，只有确认全额退款后才能释放未出库占用。"""

    __tablename__ = "refunds"
    payment_id: Mapped[str] = mapped_column(ForeignKey("payments.id"), unique=True)
    ticket_id: Mapped[str] = mapped_column(ForeignKey("tickets.id"), unique=True)
    amount_cents: Mapped[int]
    submitted: Mapped[bool] = mapped_column(default=False)
    verified_at: Mapped[datetime | None]
    channel_id: Mapped[str | None] = mapped_column(unique=True)
    verified: Mapped[bool] = mapped_column(default=False)
    __table_args__ = (CheckConstraint("amount_cents > 0"),)


class ReturnReceipt(Record):
    """按原单唯一登记仓库核验，隔离货物和可售回库分别计数，交接依据加密。"""

    __tablename__ = "return_receipts"
    ticket_id: Mapped[str] = mapped_column(ForeignKey("tickets.id"), unique=True)
    order_id: Mapped[str] = mapped_column(ForeignKey("orders.id"), unique=True)
    actor: Mapped[str] = mapped_column(ForeignKey("accounts.id"))
    evidence_secret: Mapped[str]
    items: Mapped[list[dict[str, object]]] = mapped_column(JSONB)
    received: Mapped[int]
    restocked: Mapped[int]
    quarantined: Mapped[int]
    __table_args__ = (
        CheckConstraint(
            "received > 0 AND restocked >= 0 AND quarantined >= 0 AND received = restocked + quarantined"
        ),
    )


class Reconciliation(Record):
    """本店按日核账结果；仅持久化差异与核对时标准行的密文，不直接改写资金。"""

    __tablename__ = "reconciliations"
    shop: Mapped[str] = mapped_column(ForeignKey("stores.code"))
    actor: Mapped[str] = mapped_column(ForeignKey("accounts.id"))
    day: Mapped[date]
    matched: Mapped[int]
    local_count: Mapped[int]
    channel_count: Mapped[int]
    evidence_secret: Mapped[str]
    differences: Mapped[list[dict[str, object]]] = mapped_column(JSONB)
    __table_args__ = (Index("ix_reconciliation_day", "shop", "day", "created_at"),)
