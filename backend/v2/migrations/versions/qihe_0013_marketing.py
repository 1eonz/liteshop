"""店铺活动、会员、权益与逐单计分来源。旧客户不默认入会，不推算过去积分。"""

from datetime import datetime

import sqlalchemy as sa
from alembic import op

revision: str = "qihe_0013"
down_revision: str | None = "qihe_0012"
branch_labels = None
depends_on = None


def _record() -> tuple[sa.Column[str], sa.Column[datetime]]:
    """四张表均使用随机编号并保存 UTC 创建时间。"""
    return sa.Column("id", sa.String(), primary_key=True), sa.Column(
        "created_at", sa.DateTime(timezone=True), nullable=False
    )


def upgrade() -> None:
    """以数据库唯一性保护同人同活动、同单计分。"""
    op.create_table(
        "memberships",
        *_record(),
        sa.Column("shop", sa.String(), sa.ForeignKey("stores.code"), nullable=False),
        sa.Column("account_id", sa.String(), sa.ForeignKey("accounts.id"), nullable=False),
        sa.Column("joined", sa.Boolean(), nullable=False),
        sa.UniqueConstraint("shop", "account_id"),
    )
    op.create_table(
        "campaigns",
        *_record(),
        sa.Column("shop", sa.String(), sa.ForeignKey("stores.code"), nullable=False),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("kind", sa.String(), nullable=False),
        sa.Column("threshold_cents", sa.Integer(), nullable=False),
        sa.Column("value", sa.Integer(), nullable=False),
        sa.Column("limit", sa.Integer(), nullable=False),
        sa.Column("starts_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ends_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("active", sa.Boolean(), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.CheckConstraint("kind IN ('FIXED','PERCENT','FULL_REDUCTION')"),
        sa.CheckConstraint('threshold_cents>=0 AND value>0 AND "limit" BETWEEN 1 AND 1000000'),
        sa.CheckConstraint("ends_at>starts_at AND revision>0"),
    )
    op.create_index("ix_campaign_shop_time", "campaigns", ["shop", "created_at"])
    op.create_table(
        "entitlements",
        *_record(),
        sa.Column("campaign_id", sa.String(), sa.ForeignKey("campaigns.id"), nullable=False),
        sa.Column("account_id", sa.String(), sa.ForeignKey("accounts.id"), nullable=False),
        sa.Column("order_id", sa.String(), sa.ForeignKey("orders.id"), unique=True),
        sa.Column("status", sa.String(), nullable=False),
        sa.UniqueConstraint("campaign_id", "account_id"),
        sa.CheckConstraint(
            "(status='CLAIMED' AND order_id IS NULL) OR (status IN ('RESERVED','USED') AND order_id IS NOT NULL)"
        ),
    )
    op.create_index("ix_entitlements_account_id", "entitlements", ["account_id"])
    op.create_table(
        "order_rewards",
        *_record(),
        sa.Column("order_id", sa.String(), sa.ForeignKey("orders.id"), nullable=False, unique=True),
        sa.Column("membership_id", sa.String(), sa.ForeignKey("memberships.id"), nullable=False),
        sa.Column("amount_cents", sa.Integer(), nullable=False),
        sa.CheckConstraint("amount_cents>=0"),
    )
    op.create_index("ix_order_rewards_membership_id", "order_rewards", ["membership_id"])


def downgrade() -> None:
    """避免通过自动降级抹掉已核销权益或退款后的计分结果。"""
    raise RuntimeError("需核对会员和活动历史记录")
