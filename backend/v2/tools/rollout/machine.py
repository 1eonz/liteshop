"""宿主机上的单实例工具。只对本地 Docker 引擎和独立 Compose 项目执行命令，绝不转交远端环境。"""

import os
import re
import secrets
import subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import IO

from cryptography.fernet import Fernet

from qihe.core.config import ROOT, Settings

OPS = ROOT / "ops"
INSTANCE = re.compile(r"[a-z][a-z0-9-]{0,23}")
TAG = re.compile(r"r[1-9][0-9]{0,5}")


def location(base: Path, instance: str, release: bool) -> Path:
    """实例名同时限定项目和数据卷。配置放在仓库外，发布与演练永不共用目录。"""
    if not base.is_absolute() or not INSTANCE.fullmatch(instance):
        raise ValueError("请指定绝对配置目录及小写实例名")
    profile = "release" if release else "drill"
    path = base.resolve() / f"qihe41-{profile}-{instance}"
    if path.resolve() != path or path.is_relative_to(ROOT.parents[1]):
        raise ValueError("部署资料必须放置在仓库外单独目录")
    return path


def initialize(folder: Path, port: int) -> None:
    """仅创建一次本机演练目录与随机口令，不处理真实配置，也不读取宿主机演示库。"""
    if not 18000 <= port <= 18999 or not folder.name.startswith("qihe41-drill-"):
        raise ValueError("本机演练请使用 18000 至 18999 独立回环端口")
    values = {
        "QIHE_PROFILE": "DRILL",
        "QIHE_MODE": "LOCAL",
        "QIHE_PORT": str(port),
        "QIHE_FIELD_KEY": Fernet.generate_key().decode(),
    }
    for key in ("SIGNING_KEY", "DB_PASSWORD", "REDIS_PASSWORD", "ADMIN_PASSWORD"):
        values[f"QIHE_{key}"] = secrets.token_urlsafe(36)
    values["SONGYU_ADMIN_PASSWORD"] = secrets.token_urlsafe(36)
    folder.mkdir(mode=0o700, parents=True, exist_ok=False)
    descriptor = os.open(folder / ".env", os.O_CREAT | os.O_WRONLY | os.O_EXCL, 0o600)
    with os.fdopen(descriptor, "w", encoding="utf-8", newline="\n") as target:
        target.writelines(f"{name}={value}\n" for name, value in values.items())


def docker(
    *arguments: str,
    environment: dict[str, str] | None = None,
    source: IO[bytes] | None = None,
    interactive: bool = False,
) -> str:
    """无 shell 执行并限制时长。屏蔽原始错误流，避免 CLI 输出环境、归档正文和敏感参数。"""
    env = {key: val for key, val in os.environ.items() if not key.startswith(("COMPOSE_", "QIHE_"))}
    env["COMPOSE_DISABLE_ENV_FILE"] = "1"
    env.update(environment or {})
    if interactive:
        # 只有手工开店保留前台 TTY。口令由容器内 getpass 隐藏读取，不经宿主参数和日志。
        if subprocess.run(["docker", *arguments], cwd=OPS, env=env).returncode:
            raise RuntimeError("开店未完成，请核对店号、状态和输入")
        return ""
    result = subprocess.run(
        ["docker", *arguments],
        check=False,
        cwd=OPS,
        env=env,
        stdin=source or subprocess.DEVNULL,
        capture_output=True,
        timeout=900,
    )
    if result.returncode:
        raise RuntimeError(f"Docker {arguments[0]} 操作失败，已停止后续步骤")
    return result.stdout.decode("utf-8").strip()


def local_engine() -> None:
    """拒绝远端 Docker 套接字、SSH 上下文与额外构建器，避免向外部主机发送源码和目录。"""
    if any(os.getenv(key) for key in ("DOCKER_HOST", "BUILDKIT_HOST", "BUILDX_BUILDER")):
        raise RuntimeError("不允许覆盖本机 Docker 引擎")
    host = docker("context", "inspect", "--format", "{{.Endpoints.docker.Host}}")
    if not host.startswith(("npipe:////./pipe/", "unix:///")):
        raise RuntimeError("仅支持本机 Docker 引擎")


@dataclass(frozen=True, repr=False)
class Machine:
    """绑定实例、配置和 API 端口。PS、健康检查等只读动作不创建目录、数据源或归档。"""

    folder: Path
    config: Settings
    port: int

    @classmethod
    def load(cls, folder: Path, release: bool) -> "Machine":
        """预检服务环境，只有本机回环映射可发布，不接收任意数据库地址或 Compose 名。"""
        config = Settings.from_file(folder / ".env", "RELEASE" if release else "DRILL")
        port = config.values.get("QIHE_PORT", "")
        if not re.fullmatch(r"18[0-9]{3}", port):
            raise ValueError("请配置 18000 至 18999 的独立回环端口")
        return cls(folder, config, int(port))

    def image(self, tag: str) -> str:
        """所有镜像保留在该实例本地仓库名下，只允许带明确序号的标签。"""
        if not TAG.fullmatch(tag):
            raise ValueError("镜像标签应为 r 加正整数")
        return f"{self.folder.name}-api:{tag}"

    def compose(self, tag: str, *arguments: str, interactive: bool = False) -> str:
        """仅向 Compose 转交内部服务所需的独立口令及公开参数，不把字段密钥传给数据库。"""
        env = {
            "QIHE_IMAGE": self.image(tag),
            "QIHE_PROFILE": self.config.profile,
            "QIHE_ENV_FILE": (self.folder / ".env").as_posix(),
            "QIHE_DATABASE": str(self.config.database.database),
            "QIHE_PORT": str(self.port),
            "QIHE_DB_PASSWORD": self.config.values["QIHE_DB_PASSWORD"],
            "QIHE_REDIS_PASSWORD": self.config.values["QIHE_REDIS_PASSWORD"],
        }
        return docker(
            "compose",
            "-f",
            "compose.yaml",
            "-p",
            self.folder.name,
            *arguments,
            environment=env,
            interactive=interactive,
        )

    def run(self, tag: str, service: str, *arguments: str) -> str:
        """执行独立维护动作，不隐式启动依赖或下载镜像，退出仅释放本次无状态临时容器。"""
        return self.compose(
            tag,
            "run",
            "--rm",
            "-T",
            "--no-deps",
            "--pull",
            "never",
            service,
            *arguments,
        )

    def postgres(self, tag: str, *arguments: str) -> str:
        """只允许从该项目 PostgreSQL 容器内执行本库查询和新库恢复。"""
        return self.compose(tag, "exec", "-T", "postgres", *arguments)
