"""按店保存有限数量的首页草稿和两版快照。交易数据与营业资格仍由原业务表维护。"""

from sqlalchemy import CheckConstraint, ForeignKey
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from qihe.models.base import Base


class StorePages(Base):
    """每店一行，独立修订号覆盖所有编辑动作。分列存放快照，访客查询只取生效列。"""

    __tablename__ = "store_pages"
    shop: Mapped[str] = mapped_column(ForeignKey("stores.code"), primary_key=True)
    revision: Mapped[int]
    pages: Mapped[list[dict[str, object]]] = mapped_column(JSONB)
    # 撤回或没有上一版时写 SQL NULL，避免 JSON null 与数据库空值两套判断。
    published: Mapped[dict[str, object] | None] = mapped_column(JSONB(none_as_null=True))
    previous: Mapped[dict[str, object] | None] = mapped_column(JSONB(none_as_null=True))
    __table_args__ = (
        CheckConstraint("revision > 0"),
        CheckConstraint("jsonb_typeof(pages) = 'array' AND jsonb_array_length(pages) <= 20"),
    )
