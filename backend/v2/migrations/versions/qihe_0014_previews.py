"""五分钟只读装修预览。旧页面与已经发布的布局无需回填。"""

import sqlalchemy as sa
from alembic import op

revision: str = "qihe_0014"
down_revision: str | None = "qihe_0013"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """加密保留授权码，独立撤销权限，不将草稿副本写进公共快照。"""
    op.create_table(
        "store_previews",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("shop", sa.String(), sa.ForeignKey("stores.code"), nullable=False),
        sa.Column("login_id", sa.String(), sa.ForeignKey("logins.id"), nullable=False),
        sa.Column("page_id", sa.Integer(), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column("code_digest", sa.String(), nullable=False, unique=True),
        sa.Column("code_secret", sa.String(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked", sa.Boolean(), nullable=False),
    )
    op.create_index("ix_store_preview_shop_expiry", "store_previews", ["shop", "expires_at"])


def downgrade() -> None:
    """有效授权不允许通过降级删除。"""
    raise RuntimeError("先核对预览授权并按备份流程处理")
