"""加入自愿服务通知、经营记录和原单销售资料。旧店无授权，历史订单不推测批准信息。"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision: str = "qihe_0010"
down_revision: str | None = "qihe_0009"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """只增加空表和可空快照。订单和实收记录在此次升级中不发生变更。"""
    op.add_column("orders", sa.Column("sale_evidence", JSONB()))
    op.create_table(
        "notice_preferences",
        sa.Column("account_id", sa.String(), sa.ForeignKey("accounts.id"), primary_key=True),
        sa.Column("shop", sa.String(), sa.ForeignKey("stores.code"), nullable=False),
        sa.Column("subscribe", sa.Boolean(), nullable=False),
        sa.Column("sms", sa.Boolean(), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.CheckConstraint("revision>0"),
    )
    op.create_table(
        "service_notices",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("order_id", sa.String(), sa.ForeignKey("orders.id"), nullable=False),
        sa.Column("kind", sa.String(), nullable=False),
        sa.Column("source", sa.String(), nullable=False),
        sa.Column("subscription_state", sa.String(), nullable=False),
        sa.Column("sms_state", sa.String(), nullable=False),
        sa.UniqueConstraint("order_id", "kind", "source"),
        sa.CheckConstraint("kind IN ('RECALL','SHIPMENT','REFUND','SERVICE')"),
        sa.CheckConstraint("subscription_state IN ('DISABLED','SIMULATED','FAILED','PENDING')"),
        sa.CheckConstraint("sms_state IN ('DISABLED','SIMULATED','FAILED','PENDING')"),
    )
    op.create_table(
        "order_care",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("order_id", sa.String(), sa.ForeignKey("orders.id"), nullable=False),
        sa.Column("actor_id", sa.String(), sa.ForeignKey("accounts.id"), nullable=False),
        sa.Column("notice_id", sa.String(), sa.ForeignKey("service_notices.id")),
        sa.Column("kind", sa.String(), nullable=False),
        sa.Column("note_secret", sa.String(), nullable=False),
        sa.Column("outcome", sa.String(), nullable=False),
        sa.CheckConstraint("kind IN ('PHARMACY','FOLLOW_UP','RETRY')"),
        sa.CheckConstraint("outcome IN ('NOT_APPLICABLE','UNREACHED','CONTACTED','DISPOSED')"),
    )
    op.create_index("ix_care_order_time", "order_care", ["order_id", "created_at"])


def downgrade() -> None:
    """不允许通过降级删除商家的经营留痕或买家授权证据。"""
    raise RuntimeError("需人工核验经营资料与服务通知")
