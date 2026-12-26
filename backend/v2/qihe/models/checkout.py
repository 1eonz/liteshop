"""买家私有购物清单、收货地址与不能重复下单的报价凭据。"""

from datetime import datetime

from sqlalchemy import CheckConstraint, ForeignKey, Index, UniqueConstraint, text
from sqlalchemy.orm import Mapped, mapped_column

from qihe.models.base import Record


class Address(Record):
    """按账户隔离可保存的收件资料，默认地址由部分唯一索引兜底。"""

    __tablename__ = "addresses"
    account_id: Mapped[str] = mapped_column(ForeignKey("accounts.id"), index=True)
    address_secret: Mapped[str]
    is_default: Mapped[bool]
    __table_args__ = (
        Index(
            "uq_default_receiver", "account_id", unique=True, postgresql_where=text("is_default")
        ),
    )


class CartLine(Record):
    """同一买家、同一规格只保留一行。可售条件不在购物车上缓存。"""

    __tablename__ = "cart_lines"
    account_id: Mapped[str] = mapped_column(ForeignKey("accounts.id"))
    sku_id: Mapped[str] = mapped_column(ForeignKey("skus.id"))
    quantity: Mapped[int]
    __table_args__ = (
        UniqueConstraint("account_id", "sku_id"),
        CheckConstraint("quantity BETWEEN 1 AND 99"),
    )


class Quote(Record):
    """凭据只记录条件摘要和过期时间，防止客户端改变任一项并按旧价结算。"""

    __tablename__ = "quotes"
    account_id: Mapped[str] = mapped_column(ForeignKey("accounts.id"), index=True)
    fingerprint: Mapped[str]
    expires_at: Mapped[datetime]
    used: Mapped[bool] = mapped_column(default=False)
