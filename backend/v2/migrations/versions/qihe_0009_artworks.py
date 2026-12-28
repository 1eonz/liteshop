"""按店和类目保存经服务端重新编码的商品静物图，不保存上传原件。"""

import sqlalchemy as sa
from alembic import op

revision: str = "qihe_0009"
down_revision: str | None = "qihe_0008"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """老商品继续引用随包键。本表不为演示图片伪造上传记录。"""
    op.create_table(
        "artworks",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("shop", sa.String(), sa.ForeignKey("stores.code"), nullable=False),
        sa.Column("department", sa.String(), nullable=False),
        sa.Column("image_data", sa.String(), nullable=False),
        sa.Column("active", sa.Boolean(), nullable=False),
        sa.CheckConstraint("department IN ('DAILY','PRIVATE','OTC')"),
        sa.CheckConstraint("length(image_data) BETWEEN 4 AND 32768"),
    )
    op.create_index("ix_artwork_shop", "artworks", ["shop", "active", "department", "created_at"])


def downgrade() -> None:
    """保留历史引用供人工复核。"""
    raise RuntimeError("禁止自动删除门店已上传的素材")
