"""业务会话签发、敏感字段加密和防重摘要均使用成熟库，密钥只取自当前环境。"""

import asyncio
import hmac
from datetime import datetime

from cryptography.fernet import Fernet
from jose import JWTError, jwt
from passlib.hash import bcrypt

from qihe.core.config import Settings
from qihe.core.errors import unauthorized


class Security:
    """签名用途与字段加密密钥分离，记录绑定用途以防跨场景误读。"""

    def __init__(self, config: Settings) -> None:
        """按进程创建受限的密钥封装，避免各业务域直接处理凭据。"""
        self._box = Fernet(config.values["QIHE_FIELD_KEY"])
        self._signing = config.values["QIHE_SIGNING_KEY"]
        # 调换应用或运行模式后旧会话失效。标识放入摘要，JWT 不携带原 AppID。
        issuer = config.values["WX_APP_ID"] if config.mode == "WECHAT" else config.mode
        self._audience = self.digest("qihe-v2", issuer)

    def seal(self, text: str) -> str:
        """为每次写入生成独立的带认证密文。"""
        return self._box.encrypt(text.encode()).decode()

    def open(self, secret: str) -> str:
        """解密失败将中断当前事务，绝不以空白资料继续履约。"""
        return self._box.decrypt(secret).decode()

    def digest(self, context: str, value: str) -> str:
        """带密钥的内容指纹避免从持久记录枚举地址、口令或设备码。"""
        return hmac.digest(self._signing.encode(), f"{context}\0{value}".encode(), "sha256").hex()

    def token(self, session_id: str, shop: str, expires: datetime) -> str:
        """JWT 只携带会话引用、店铺与截止时刻，实际角色由数据库判定。"""
        return jwt.encode(
            {
                "sub": session_id,
                "shop": shop,
                "exp": int(expires.timestamp()),
                "aud": self._audience,
            },
            self._signing,
            algorithm="HS256",
        )

    def session(self, token: str, shop: str) -> str:
        """限制算法、受众与店铺，缺少约束字段或过期均拒绝。"""
        try:
            payload = jwt.decode(
                token,
                self._signing,
                algorithms=["HS256"],
                audience=self._audience,
                options={"require_exp": True, "require_aud": True, "require_sub": True},
            )
        except (JWTError, ValueError, TypeError):
            raise unauthorized() from None
        subject = payload.get("sub")
        if payload.get("shop") != shop or not isinstance(subject, str):
            raise unauthorized()
        return subject


async def hash_password(password: str) -> str:
    """运营账号创建与改密共用，按成本 12 计算，超长输入严禁由 bcrypt 静默截断。"""
    if len(password.encode()) > 72 or "\0" in password:
        raise ValueError("管理员口令格式错误")
    return await asyncio.to_thread(bcrypt.using(rounds=12).hash, password)


async def verify_password(password: str, stored: str) -> bool:
    """bcrypt 最多处理 72 字节，超过时直接拒绝，避免截断后误匹配。"""
    if not stored or "\0" in password or len(password.encode()) > 72:
        return False
    return await asyncio.to_thread(bcrypt.verify, password, stored)
