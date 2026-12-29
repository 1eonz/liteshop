"""只读预览不复制草稿。通过原登录和装修修订号检查有效性。"""

from datetime import datetime

from sqlalchemy import ForeignKey, Index
from sqlalchemy.orm import Mapped, mapped_column

from qihe.models.base import Record


class StorePreview(Record):
    """授权码只保存带密钥摘要和用于同请求重放的密文，均不进审计。"""

    __tablename__ = "store_previews"
    shop: Mapped[str] = mapped_column(ForeignKey("stores.code"))
    login_id: Mapped[str] = mapped_column(ForeignKey("logins.id"))
    page_id: Mapped[int]
    revision: Mapped[int]
    code_digest: Mapped[str] = mapped_column(unique=True)
    code_secret: Mapped[str]
    expires_at: Mapped[datetime]
    revoked: Mapped[bool] = mapped_column(default=False)
    __table_args__ = (Index("ix_store_preview_shop_expiry", "shop", "expires_at"),)
