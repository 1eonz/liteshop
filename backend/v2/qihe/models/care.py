"""买家主动选择的服务渠道、最小通知事件和门店受限的跟进记录。"""

from sqlalchemy import CheckConstraint, ForeignKey, Index, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from qihe.models.base import Base, Record


class Preference(Base):
    """同店买家只有一份独立修订的偏好，未登记时两种渠道均关闭。"""

    __tablename__ = "notice_preferences"
    account_id: Mapped[str] = mapped_column(ForeignKey("accounts.id"), primary_key=True)
    shop: Mapped[str] = mapped_column(ForeignKey("stores.code"))
    subscribe: Mapped[bool]
    sms: Mapped[bool]
    revision: Mapped[int]
    __table_args__ = (CheckConstraint("revision>0"),)


class Notice(Record):
    """一个来源事件只产生一条站内记录，渠道状态彼此独立，重试不能新增同一事件。"""

    __tablename__ = "service_notices"
    order_id: Mapped[str] = mapped_column(ForeignKey("orders.id"))
    kind: Mapped[str]
    source: Mapped[str]
    subscription_state: Mapped[str]
    sms_state: Mapped[str]
    __table_args__ = (
        UniqueConstraint("order_id", "kind", "source"),
        CheckConstraint("kind IN ('RECALL','SHIPMENT','REFUND','SERVICE')"),
        CheckConstraint("subscription_state IN ('DISABLED','SIMULATED','FAILED','PENDING')"),
        CheckConstraint("sms_state IN ('DISABLED','SIMULATED','FAILED','PENDING')"),
    )


class CareEntry(Record):
    """受理人员与处置结果按原单只追加，服务正文使用业务密钥加密。"""

    __tablename__ = "order_care"
    order_id: Mapped[str] = mapped_column(ForeignKey("orders.id"))
    actor_id: Mapped[str] = mapped_column(ForeignKey("accounts.id"))
    notice_id: Mapped[str | None] = mapped_column(ForeignKey("service_notices.id"))
    kind: Mapped[str]
    note_secret: Mapped[str]
    outcome: Mapped[str]
    __table_args__ = (
        Index("ix_care_order_time", "order_id", "created_at"),
        CheckConstraint("kind IN ('PHARMACY','FOLLOW_UP','RETRY')"),
        CheckConstraint("outcome IN ('NOT_APPLICABLE','UNREACHED','CONTACTED','DISPOSED')"),
    )
