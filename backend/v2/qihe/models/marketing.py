"""会员选择、门店营销和逐单权益。积分只由真实收款和退款核实驱动。"""

from datetime import datetime

from sqlalchemy import CheckConstraint, ForeignKey, Index, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from qihe.models.base import Record


class Membership(Record):
    """每个买家在本店最多一份加入选择，退出时保留既有订单依据。"""

    __tablename__ = "memberships"
    shop: Mapped[str] = mapped_column(ForeignKey("stores.code"))
    account_id: Mapped[str] = mapped_column(ForeignKey("accounts.id"))
    joined: Mapped[bool]
    __table_args__ = (UniqueConstraint("shop", "account_id"),)


class Campaign(Record):
    """活动在首次创建后仅允许启停，已使用的优惠不随运营调整重算。"""

    __tablename__ = "campaigns"
    shop: Mapped[str] = mapped_column(ForeignKey("stores.code"))
    name: Mapped[str]
    kind: Mapped[str]
    threshold_cents: Mapped[int]
    value: Mapped[int]
    limit: Mapped[int]
    starts_at: Mapped[datetime]
    ends_at: Mapped[datetime]
    active: Mapped[bool] = mapped_column(default=True)
    revision: Mapped[int] = mapped_column(default=1)
    __table_args__ = (
        Index("ix_campaign_shop_time", "shop", "created_at"),
        CheckConstraint("kind IN ('FIXED','PERCENT','FULL_REDUCTION')"),
        CheckConstraint('threshold_cents>=0 AND value>0 AND "limit" BETWEEN 1 AND 1000000'),
        CheckConstraint("ends_at>starts_at AND revision>0"),
    )


class Entitlement(Record):
    """每人每活动最多一份权益，领取后可绑定订单，未支付撤单按券种释放。"""

    __tablename__ = "entitlements"
    campaign_id: Mapped[str] = mapped_column(ForeignKey("campaigns.id"))
    account_id: Mapped[str] = mapped_column(ForeignKey("accounts.id"), index=True)
    order_id: Mapped[str | None] = mapped_column(ForeignKey("orders.id"), unique=True)
    status: Mapped[str]
    __table_args__ = (
        UniqueConstraint("campaign_id", "account_id"),
        CheckConstraint(
            "(status='CLAIMED' AND order_id IS NULL) OR (status IN ('RESERVED','USED') AND order_id IS NOT NULL)"
        ),
    )


class OrderReward(Record):
    """按唯一收款订单保存剩余计分商品金额，避免收款或退款通知重放重复加减。"""

    __tablename__ = "order_rewards"
    order_id: Mapped[str] = mapped_column(ForeignKey("orders.id"), unique=True)
    membership_id: Mapped[str] = mapped_column(ForeignKey("memberships.id"), index=True)
    amount_cents: Mapped[int]
    __table_args__ = (CheckConstraint("amount_cents>=0"),)
