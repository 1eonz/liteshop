"""商店、身份、会话和写操作回执；跨请求只存摘要与内部引用。"""

from datetime import datetime

from sqlalchemy import CheckConstraint, ForeignKey, Index, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from qihe.models.base import Base, Record


class Store(Base):
    """核准范围只供部署方维护，日常开关和药师状态允许本店运营员按版本调整。"""

    __tablename__ = "stores"
    code: Mapped[str] = mapped_column(primary_key=True)
    name: Mapped[str]
    demonstration: Mapped[bool]
    private_allowed: Mapped[bool]
    otc_allowed: Mapped[bool]
    licensed_until: Mapped[datetime]
    private_enabled: Mapped[bool]
    otc_enabled: Mapped[bool]
    pharmacist_on_duty: Mapped[bool]
    revision: Mapped[int] = mapped_column(default=1)
    qualification: Mapped[str]
    customer_phone: Mapped[str]
    pharmacy_notice: Mapped[str]
    __table_args__ = (CheckConstraint("revision > 0"),)


class Account(Record):
    """买家外部标识做带密钥的查找摘要，真实 openid 仅支付和物流时按需解密。"""

    __tablename__ = "accounts"
    shop: Mapped[str] = mapped_column(ForeignKey("stores.code"))
    role: Mapped[str]
    subject: Mapped[str]
    openid_secret: Mapped[str] = mapped_column(default="")
    password_hash: Mapped[str] = mapped_column(default="")
    active: Mapped[bool] = mapped_column(default=True)
    __table_args__ = (
        UniqueConstraint("shop", "role", "subject"),
        CheckConstraint("role IN ('BUYER','ADMIN')"),
    )


class Login(Record):
    """业务 JWT 绑定独立会话，登出后即使令牌尚未到期也不能访问。"""

    __tablename__ = "logins"
    account_id: Mapped[str] = mapped_column(ForeignKey("accounts.id"), index=True)
    expires_at: Mapped[datetime]
    revoked: Mapped[bool] = mapped_column(default=False)


class Receipt(Record):
    """请求回执与业务写入同事务。不同载荷撞同一幂等键时拒绝重放。"""

    __tablename__ = "receipts"
    shop: Mapped[str] = mapped_column(ForeignKey("stores.code"))
    actor: Mapped[str]
    action: Mapped[str]
    client_request_id: Mapped[str]
    digest: Mapped[str]
    resource: Mapped[str]
    __table_args__ = (UniqueConstraint("shop", "actor", "action", "client_request_id"),)


class Audit(Record):
    """只留必要的内部关联，查询响应不暴露账号、设备、地址或投诉文本。"""

    __tablename__ = "audit_logs"
    shop: Mapped[str] = mapped_column(ForeignKey("stores.code"))
    actor: Mapped[str]
    action: Mapped[str]
    resource: Mapped[str]
    request_id: Mapped[str]
    __table_args__ = (Index("ix_audit_shop_time", "shop", "created_at"),)
