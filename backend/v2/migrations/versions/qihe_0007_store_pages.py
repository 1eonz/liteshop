"""新增按店隔离的商城首页草稿和快照。已有门店不回填，首次保存前维持固定首页。"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision: str = "qihe_0007"
down_revision: str | None = "qihe_0006"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """店号主键同时约束每店只有一个当前版本。无须扫描或改写商品、订单和原经营表。"""
    op.create_table(
        "store_pages",
        sa.Column("shop", sa.String(), sa.ForeignKey("stores.code"), primary_key=True),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column("pages", JSONB(), nullable=False),
        sa.Column("published", JSONB(none_as_null=True)),
        sa.Column("previous", JSONB(none_as_null=True)),
        sa.CheckConstraint("revision > 0"),
        sa.CheckConstraint("jsonb_typeof(pages) = 'array' AND jsonb_array_length(pages) <= 20"),
    )


def downgrade() -> None:
    """恢复旧展示可撤回首页，数据库回退须独立核验，禁止丢弃运营已保存的内容。"""
    raise RuntimeError("禁止自动移除装修草稿与发布快照")
