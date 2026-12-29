"""订单成本独立修订，既有订单未登记物流成本时保留未知状态。"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision: str = "qihe_0012"
down_revision: str | None = "qihe_0011"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """新增空表，初次登记从修订号二开始，不批量重写历史订单。"""
    op.create_table(
        "order_costs",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("order_id", sa.String(), sa.ForeignKey("orders.id"), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column("shipping_cents", sa.Integer()),
        sa.Column("units", JSONB(), nullable=False),
        sa.Column("actor_id", sa.String(), sa.ForeignKey("accounts.id"), nullable=False),
        sa.Column("reason_secret", sa.String(), nullable=False),
        sa.UniqueConstraint("order_id", "revision"),
        sa.CheckConstraint("revision>1 AND (shipping_cents IS NULL OR shipping_cents>=0)"),
    )


def downgrade() -> None:
    """历史成本修订必须保留以供财务复核。"""
    raise RuntimeError("需人工核验订单成本记录")
