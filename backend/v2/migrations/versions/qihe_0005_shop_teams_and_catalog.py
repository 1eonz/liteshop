"""开店、岗位、档案和建品的增量迁移。历史经营记录和原订单保持原样。"""

import sqlalchemy as sa
from alembic import op

revision: str = "qihe_0005"
down_revision: str | None = "qihe_0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """仅原两家演示门店的既有运营账号兼容店主，未明确授权的管理员保留空岗位。"""
    for name in ("private_until", "otc_until"):
        op.add_column("stores", sa.Column(name, sa.DateTime(timezone=True)))
    for name in ("wechat_app_id", "wechat_merchant_id"):
        op.add_column("stores", sa.Column(name, sa.String()))
    op.add_column("stores", sa.Column("evidence", sa.String(), nullable=False, server_default=""))
    op.add_column("accounts", sa.Column("position", sa.String()))
    op.add_column(
        "accounts", sa.Column("revision", sa.Integer(), nullable=False, server_default="1")
    )
    op.create_check_constraint("ck_accounts_revision", "accounts", "revision > 0")
    op.create_check_constraint(
        "ck_accounts_position",
        "accounts",
        "position IS NULL OR (role='ADMIN' AND position IN ('OWNER','MANAGER','CATALOG','REVIEWER','WAREHOUSE','SUPPORT','FINANCE'))",
    )
    op.execute("""
        UPDATE accounts AS a SET position='OWNER' FROM stores AS s
        WHERE a.shop=s.code AND s.demonstration AND s.code IN ('qihe','songyu')
          AND a.role='ADMIN' AND a.subject='operator'
    """)
    for name in ("operator", "change"):
        op.add_column("audit_logs", sa.Column(name, sa.String(), nullable=False, server_default=""))

    op.create_table(
        "categories",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("shop", sa.String(), sa.ForeignKey("stores.code"), nullable=False),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("department", sa.String(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("active", sa.Boolean(), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.CheckConstraint("department IN ('DAILY','PRIVATE','OTC')"),
        sa.CheckConstraint("revision > 0 AND position BETWEEN 0 AND 9999"),
    )
    op.create_index("ix_categories_shop", "categories", ["shop"])
    op.add_column("products", sa.Column("category_id", sa.String(), sa.ForeignKey("categories.id")))
    op.create_index("ix_products_category_id", "products", ["category_id"])
    op.add_column("products", sa.Column("editor_id", sa.String(), sa.ForeignKey("accounts.id")))
    op.add_column(
        "products", sa.Column("archived", sa.Boolean(), nullable=False, server_default=sa.false())
    )
    op.create_check_constraint("ck_product_archive", "products", "NOT (archived AND published)")
    # 未称量的历史规格没有重量依据。计重地区必须补录实重后方可新报价。
    op.add_column("skus", sa.Column("weight_grams", sa.Integer()))
    op.add_column(
        "skus", sa.Column("low_stock_threshold", sa.Integer(), nullable=False, server_default="5")
    )
    op.create_check_constraint("ck_sku_weight", "skus", "weight_grams BETWEEN 1 AND 1000000")
    op.create_check_constraint("ck_sku_low", "skus", "low_stock_threshold BETWEEN 0 AND 1000000")


def downgrade() -> None:
    """人员权限和证据不可丢失，回退须经审核并使用独立副本。"""
    raise RuntimeError("请保留经营数据并通过前向迁移修复")
