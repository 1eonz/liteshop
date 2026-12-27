"""商店、身份、会话和写操作回执；跨请求只存摘要与内部引用。"""

from datetime import datetime

from sqlalchemy import CheckConstraint, ForeignKey, Index, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from qihe.models.base import Base, Record


class Store(Base):
    """店主依据凭据维护核准上限，店主及店长可另行按版本收窄日常经营范围。"""

    __tablename__ = "stores"
    code: Mapped[str] = mapped_column(primary_key=True)
    name: Mapped[str]
    demonstration: Mapped[bool]
    private_allowed: Mapped[bool]
    otc_allowed: Mapped[bool]
    licensed_until: Mapped[datetime]
    # 历史演示店只有总期限，分项空值不代表新店获得无限期许可。
    private_until: Mapped[datetime | None]
    otc_until: Mapped[datetime | None]
    evidence: Mapped[str] = mapped_column(default="")
    wechat_app_id: Mapped[str | None]
    wechat_merchant_id: Mapped[str | None]
    # 运费独立修订，修改后阻止旧报价，不主动撤回仍有效的年龄凭据。
    freight_revision: Mapped[int] = mapped_column(default=1)
    freight_rules: Mapped[list[dict[str, object]] | None] = mapped_column(JSONB)
    private_enabled: Mapped[bool]
    otc_enabled: Mapped[bool]
    pharmacist_on_duty: Mapped[bool]
    revision: Mapped[int] = mapped_column(default=1)
    qualification: Mapped[str]
    customer_phone: Mapped[str]
    pharmacy_notice: Mapped[str]
    __table_args__ = (CheckConstraint("revision > 0"), CheckConstraint("freight_revision > 0"))


class Account(Record):
    """买家外部标识做带密钥的查找摘要，真实 openid 仅支付和物流时按需解密。"""

    __tablename__ = "accounts"
    shop: Mapped[str] = mapped_column(ForeignKey("stores.code"))
    role: Mapped[str]
    subject: Mapped[str]
    openid_secret: Mapped[str] = mapped_column(default="")
    password_hash: Mapped[str] = mapped_column(default="")
    active: Mapped[bool] = mapped_column(default=True)
    # 买家和历史未核实管理员不赋岗位，API 对无岗位的管理员拒绝授权。
    position: Mapped[str | None]
    revision: Mapped[int] = mapped_column(default=1)
    __table_args__ = (
        UniqueConstraint("shop", "role", "subject"),
        CheckConstraint("revision > 0"),
        CheckConstraint(
            "position IS NULL OR (role='ADMIN' AND position IN ('OWNER','MANAGER','CATALOG','REVIEWER','WAREHOUSE','SUPPORT','FINANCE'))"
        ),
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
    """只留必要的内部关联，查询响应不暴露买家、设备、地址或投诉文本。"""

    __tablename__ = "audit_logs"
    shop: Mapped[str] = mapped_column(ForeignKey("stores.code"))
    actor: Mapped[str]
    # 只记录本店运营身份和服务选择的摘要；买家与平台回调均无操作员名。
    operator: Mapped[str] = mapped_column(default="")
    change: Mapped[str] = mapped_column(default="")
    action: Mapped[str]
    resource: Mapped[str]
    request_id: Mapped[str]
    __table_args__ = (Index("ix_audit_shop_time", "shop", "created_at"),)
