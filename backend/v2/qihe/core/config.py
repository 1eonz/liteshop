"""从明确选择的 .env 读取配置。开发、隔离演练和发布使用固定且分开的数据源。"""

import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Literal, cast

from cryptography.fernet import Fernet
from dotenv import dotenv_values
from dotenv.parser import parse_stream
from sqlalchemy import URL

from qihe.core.deployment import Profile, check_profile, https_host, release_origins
from qihe.core.incidents import destination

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
    profile: Profile = "HOST"

    @classmethod
    def load(cls) -> "Settings":
        """禁用 dotenv 插值和向上搜索，缺少任何基础凭据直接终止启动。"""
        return cls.from_file(ENV, "HOST")

    @classmethod
    def from_file(cls, path: Path, profile: Profile) -> "Settings":
        """部署入口显式传入运行范围，不能仅修改凭据文件把演示库切换到真实交易。"""
        if profile != "HOST":
            # python-dotenv 遇到坏行会继续读取，部署时额外拒绝漏项或重复覆盖，尤其是监控开关。
            seen: set[str] = set()
            with path.open(encoding="utf-8") as source:
                for item in parse_stream(source):
                    if item.error or item.key in seen:
                        raise RuntimeError("部署配置包含重复字段或格式错误")
                    if item.key:
                        seen.add(item.key)
        values = {k: v for k, v in dotenv_values(path, interpolate=False).items() if v}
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
        try:
            Fernet(values["QIHE_FIELD_KEY"])
        except ValueError:
            raise RuntimeError("请核对字段密钥格式") from None
        if profile != "HOST":
            # 口令供容器的独立配置文件读取，只允许无空白、无分隔符的高强度随机值。
            secrets = [
                values[f"QIHE_{key}"]
                for key in ("DB_PASSWORD", "REDIS_PASSWORD", "SIGNING_KEY", "FIELD_KEY")
            ]
            if len(set(secrets)) != 4 or any(
                not re.fullmatch(r"[A-Za-z0-9_-]{32,128}", item) for item in secrets[:3]
            ):
                raise RuntimeError("请为数据库、缓存、签名与字段分别配置独立随机密钥")
        check_profile(profile, values)
        destination(profile, values.get("QIHE_SENTRY_DSN", ""))
        return cls(cast(Mode, mode), values, profile=profile)

    @property
    def host(self) -> str:
        """上游网关必须保留规范服务主机；本机模式允许回环主机及临时测试端口。"""
        return https_host(self.values["QIHE_API_ORIGIN"]) if self.profile == "RELEASE" else ""

    @property
    def origins(self) -> tuple[str, ...]:
        """预检与实际请求共用同一份来源清单，不能通过前端参数扩大范围。"""
        return release_origins(self.values) if self.profile == "RELEASE" else tuple(LOCAL_ORIGINS)

    @property
    def database(self) -> URL:
        """测试只选新建的专用库和限定的 schema，拒绝任意库名、主机或端口。"""
        if self.profile != "HOST":
            if self.test_schema:
                raise ValueError("容器环境不接收测试 schema")
            return URL.create(
                "postgresql+asyncpg",
                username="qihe_service",
                password=self.values["QIHE_DB_PASSWORD"],
                host="postgres",
                port=5432,
                database="qihe_drill" if self.profile == "DRILL" else "qihe_release",
            )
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
        if self.profile != "HOST":
            return f"qihe:v2:{self.profile.lower()}:"
        return f"qihe:v2:{self.test_schema or 'demo'}:"
