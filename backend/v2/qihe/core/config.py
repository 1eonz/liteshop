"""只读取工程内显式创建的环境文件。数据库和 Redis 的目标不接受外部 URL。"""

import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Literal, cast

from cryptography.fernet import Fernet
from dotenv import dotenv_values
from sqlalchemy import URL

ROOT = Path(__file__).resolve().parents[2]
ENV = ROOT / ".env"
LOCAL_ORIGINS = [
    f"http://{host}:{port}" for host in ("127.0.0.1", "localhost") for port in (4180, 4181)
]
type Mode = Literal["LOCAL", "WECHAT", "DISABLED"]


@dataclass(frozen=True, repr=False)
class Settings:
    """本地资源的白名单配置。不在异常与调试输出展开含密钥的对象。"""

    mode: Mode
    values: dict[str, str] = field(repr=False)
    test_schema: str = ""

    @classmethod
    def load(cls) -> "Settings":
        """禁用 dotenv 插值和向上搜索，缺少任何基础凭据直接终止启动。"""
        values = {k: v for k, v in dotenv_values(ENV, interpolate=False).items() if v}
        mode = values.get("QIHE_MODE")
        if mode not in ("LOCAL", "WECHAT", "DISABLED"):
            raise RuntimeError("请在 backend/v2 显式初始化 .env，并检查模式")
        for key in (
            "QIHE_DB_PASSWORD",
            "QIHE_REDIS_PASSWORD",
            "QIHE_SIGNING_KEY",
            "QIHE_FIELD_KEY",
        ):
            if len(values.get(key, "")) < 32:
                raise RuntimeError(f"{key} 缺失或长度不足")
        Fernet(values["QIHE_FIELD_KEY"])
        if mode == "WECHAT":
            required = (
                "WX_APP_ID",
                "WX_APP_SECRET",
                "WX_MERCHANT_ID",
                "WX_CERT_SERIAL",
                "WX_PRIVATE_KEY",
                "WX_PUBLIC_KEY_ID",
                "WX_PUBLIC_KEY",
                "WX_API_V3_KEY",
                "WX_NOTIFY_URL",
            )
            if any(not values.get(k) for k in required):
                raise RuntimeError("微信配置不完整，停止启动")
        return cls(cast(Mode, mode), values)

    @property
    def database(self) -> URL:
        """测试只选新建的专用库和限定的 schema，拒绝任意库名、主机或端口。"""
        if self.test_schema and not re.fullmatch(r"test_[0-9a-f]{32}", self.test_schema):
            raise ValueError("测试 schema 标识不合法")
        return URL.create(
            "postgresql+asyncpg",
            username="qihe_v2",
            password=self.values["QIHE_DB_PASSWORD"],
            host="127.0.0.1",
            port=55460,
            database="qihe_v2_test" if self.test_schema else "qihe_v2",
        )

    @property
    def prefix(self) -> str:
        """不同测试轮次互不复用缓存，不能冲刷其他项目的键。"""
        return f"qihe:v2:{self.test_schema or 'demo'}:"
