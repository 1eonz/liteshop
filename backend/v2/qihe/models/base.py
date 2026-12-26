"""映射统一时间与随机资源编号，防止公开编号携带业务属性。"""

from datetime import UTC, datetime
from uuid import uuid4

from sqlalchemy import DateTime
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


def now() -> datetime:
    """统一生成带时区的 UTC 时刻，由 HTTP 层序列化为 ISO 8601。"""
    return datetime.now(UTC)


def identifier() -> str:
    """32 位随机十六进制串同时满足微信商户单号的长度限制。"""
    return uuid4().hex


class Base(DeclarativeBase):
    """所有时间列默认带时区，当前元数据仅属于栖和独立库。"""

    type_annotation_map = {datetime: DateTime(timezone=True)}


class Record(Base):
    """资源通用主键与不可变创建时间。插入前若有跨表引用须显式分配主键。"""

    __abstract__ = True
    id: Mapped[str] = mapped_column(primary_key=True, default=identifier)
    created_at: Mapped[datetime] = mapped_column(default=now)
