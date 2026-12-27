"""运费、批次流水、订单修订、实收和按日账目。只记录迁移后可核实的新事实。"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision: str = "qihe_0006"
down_revision: str | None = "qihe_0005"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """不以退款申请时间代填历史退款确认时间，不为历史订单补造重量或库存流水。"""
    op.add_column(
        "stores", sa.Column("freight_revision", sa.Integer(), nullable=False, server_default="1")
    )
    op.add_column("stores", sa.Column("freight_rules", JSONB()))
    op.create_check_constraint("ck_store_freight_revision", "stores", "freight_revision > 0")
    op.add_column("orders", sa.Column("revision", sa.Integer(), nullable=False, server_default="1"))
    op.add_column(
        "orders", sa.Column("internal_note_secret", sa.String(), nullable=False, server_default="")
    )
    op.create_check_constraint("ck_order_revision", "orders", "revision > 0")
    op.add_column(
        "tickets",
        sa.Column("return_requested", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    for name in ("refunds", "late_refunds"):
        op.add_column(name, sa.Column("verified_at", sa.DateTime(timezone=True)))
    op.create_table(
        "order_adjustments",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("order_id", sa.String(), sa.ForeignKey("orders.id"), nullable=False),
        sa.Column("actor", sa.String(), sa.ForeignKey("accounts.id"), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column("action", sa.String(), nullable=False),
        sa.Column("reason_secret", sa.String(), nullable=False),
        sa.Column("previous_address_secret", sa.String(), nullable=False),
        sa.Column("sku_id", sa.String(), sa.ForeignKey("skus.id")),
        sa.Column("previous_cents", sa.Integer()),
        sa.Column("revised_cents", sa.Integer()),
        sa.UniqueConstraint("order_id", "revision"),
        sa.CheckConstraint("action IN ('PRICE','ADDRESS','NOTE','CANCEL')"),
    )
    op.create_table(
        "return_receipts",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "ticket_id", sa.String(), sa.ForeignKey("tickets.id"), unique=True, nullable=False
        ),
        sa.Column("order_id", sa.String(), sa.ForeignKey("orders.id"), unique=True, nullable=False),
        sa.Column("actor", sa.String(), sa.ForeignKey("accounts.id"), nullable=False),
        sa.Column("evidence_secret", sa.String(), nullable=False),
        sa.Column("items", JSONB(), nullable=False),
        sa.Column("received", sa.Integer(), nullable=False),
        sa.Column("restocked", sa.Integer(), nullable=False),
        sa.Column("quarantined", sa.Integer(), nullable=False),
        sa.CheckConstraint(
            "received > 0 AND restocked >= 0 AND quarantined >= 0 AND received = restocked + quarantined"
        ),
    )
    op.create_table(
        "reconciliations",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("shop", sa.String(), sa.ForeignKey("stores.code"), nullable=False),
        sa.Column("actor", sa.String(), sa.ForeignKey("accounts.id"), nullable=False),
        sa.Column("day", sa.Date(), nullable=False),
        sa.Column("matched", sa.Integer(), nullable=False),
        sa.Column("local_count", sa.Integer(), nullable=False),
        sa.Column("channel_count", sa.Integer(), nullable=False),
        sa.Column("evidence_secret", sa.String(), nullable=False),
        sa.Column("differences", JSONB(), nullable=False),
    )
    op.create_index("ix_reconciliation_day", "reconciliations", ["shop", "day", "created_at"])
    op.create_table(
        "inventory_entries",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("shop", sa.String(), sa.ForeignKey("stores.code"), nullable=False),
        sa.Column("product_id", sa.String(), sa.ForeignKey("products.id"), nullable=False),
        sa.Column("sku_id", sa.String(), sa.ForeignKey("skus.id"), nullable=False),
        sa.Column("batch_id", sa.String(), sa.ForeignKey("batches.id"), nullable=False),
        sa.Column("order_id", sa.String(), sa.ForeignKey("orders.id")),
        sa.Column("request_id", sa.String(), nullable=False),
        sa.Column("title", sa.String(), nullable=False),
        sa.Column("sku_label", sa.String(), nullable=False),
        sa.Column("lot_no", sa.String(), nullable=False),
        sa.Column("kind", sa.String(), nullable=False),
        sa.Column("quantity", sa.Integer(), nullable=False),
        sa.Column("physical_delta", sa.Integer(), nullable=False),
        sa.Column("locked_delta", sa.Integer(), nullable=False),
        sa.Column("physical", sa.Integer(), nullable=False),
        sa.Column("locked", sa.Integer(), nullable=False),
        sa.UniqueConstraint("batch_id", "order_id", "kind"),
        sa.CheckConstraint("quantity >= 0 AND physical >= locked AND locked >= 0"),
    )
    op.create_index("ix_inventory_shop_time", "inventory_entries", ["shop", "created_at"])
    op.create_index("ix_inventory_shop_sku", "inventory_entries", ["shop", "sku_id", "created_at"])
    op.create_index(
        "ix_inventory_shop_order", "inventory_entries", ["shop", "order_id", "created_at"]
    )


def downgrade() -> None:
    """保留实收与对账证据，回退应从独立副本核实行数与历史数据后另行复核。"""
    raise RuntimeError("禁止自动移除资金和库存历史")
