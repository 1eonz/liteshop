"""增加采购和分仓表，不移动原有库存，不回填历史供应商或进价。"""

import sqlalchemy as sa
from alembic import op

revision: str = "qihe_0011"
down_revision: str | None = "qihe_0010"
branch_labels = None
depends_on = None


def _record() -> tuple[sa.Column[str], sa.Column[object]]:
    """每张新表沿用原资源主键与带时区的创建时刻。"""
    return sa.Column("id", sa.String(), primary_key=True), sa.Column(
        "created_at", sa.DateTime(timezone=True), nullable=False
    )


def _shop() -> sa.Column[str]:
    """门店码属于既有门店，不修改主体或关联角色。"""
    return sa.Column("shop", sa.String(), sa.ForeignKey("stores.code"), nullable=False)


def upgrade() -> None:
    """主仓仍在 batches，备货仓只能引用同一实物批次。"""
    for table in ("suppliers", "warehouses"):
        details = (
            [sa.Column("details_secret", sa.String(), nullable=False)]
            if table == "suppliers"
            else []
        )
        op.create_table(
            table,
            *_record(),
            _shop(),
            sa.Column("name", sa.String(), nullable=False),
            *details,
            sa.Column("active", sa.Boolean(), nullable=False),
            sa.Column("revision", sa.Integer(), nullable=False),
            sa.UniqueConstraint("shop", "name"),
            sa.CheckConstraint("revision>0"),
        )
    op.create_table(
        "warehouse_stocks",
        *_record(),
        sa.Column("warehouse_id", sa.String(), sa.ForeignKey("warehouses.id"), nullable=False),
        sa.Column("batch_id", sa.String(), sa.ForeignKey("batches.id"), nullable=False),
        sa.Column("physical", sa.Integer(), nullable=False),
        sa.UniqueConstraint("warehouse_id", "batch_id"),
        sa.CheckConstraint("physical BETWEEN 0 AND 1000000"),
    )
    op.create_index("ix_warehouse_stocks_batch_id", "warehouse_stocks", ["batch_id"])
    op.create_table(
        "purchases",
        *_record(),
        _shop(),
        sa.Column("supplier_id", sa.String(), sa.ForeignKey("suppliers.id"), nullable=False),
        sa.Column("supplier_name", sa.String(), nullable=False),
        sa.Column("sku_id", sa.String(), sa.ForeignKey("skus.id"), nullable=False),
        sa.Column("title", sa.String(), nullable=False),
        sa.Column("sku_label", sa.String(), nullable=False),
        sa.Column("quantity", sa.Integer(), nullable=False),
        sa.Column("unit_cents", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(), nullable=False),
        sa.Column("batch_id", sa.String(), sa.ForeignKey("batches.id"), unique=True),
        sa.Column("returned", sa.Integer(), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column("cancel_secret", sa.String(), nullable=False),
        sa.CheckConstraint("quantity BETWEEN 1 AND 1000000 AND unit_cents > 0 AND revision > 0"),
        sa.CheckConstraint("returned BETWEEN 0 AND quantity"),
        sa.CheckConstraint(
            "(status IN ('PENDING','CANCELLED') AND batch_id IS NULL AND returned=0) OR "
            "(status='RECEIVED' AND batch_id IS NOT NULL AND returned<quantity) OR "
            "(status='RETURNED' AND batch_id IS NOT NULL AND returned=quantity)"
        ),
    )
    op.create_index("ix_purchase_shop_time", "purchases", ["shop", "created_at"])
    op.create_table(
        "stock_moves",
        *_record(),
        _shop(),
        sa.Column("batch_id", sa.String(), sa.ForeignKey("batches.id"), nullable=False),
        sa.Column("warehouse_id", sa.String(), sa.ForeignKey("warehouses.id")),
        sa.Column("target_id", sa.String(), sa.ForeignKey("warehouses.id")),
        sa.Column("action", sa.String(), nullable=False),
        sa.Column("quantity", sa.Integer(), nullable=False),
        sa.Column("before", sa.Integer(), nullable=False),
        sa.Column("after", sa.Integer(), nullable=False),
        sa.Column("actor_id", sa.String(), sa.ForeignKey("accounts.id"), nullable=False),
        sa.Column("request_id", sa.String(), nullable=False),
        sa.Column("reason_secret", sa.String(), nullable=False),
        sa.CheckConstraint("action IN ('COUNT','TRANSFER','RECEIVE','RETURN')"),
        sa.CheckConstraint("quantity >= 0 AND before >= 0 AND after >= 0"),
    )
    op.create_index("ix_moves_batch_time", "stock_moves", ["shop", "batch_id", "created_at"])


def downgrade() -> None:
    """禁止删除已有采购与分仓凭证。"""
    raise RuntimeError("需人工核验采购与库存记录")
