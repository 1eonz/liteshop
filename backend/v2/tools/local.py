"""从 backend/v2 执行本机管理命令。默认不写配置、不连接远程、不运行旧工程。"""

import argparse
import asyncio
import os
import secrets
import subprocess

import uvicorn
from alembic import command
from alembic.config import Config
from cryptography.fernet import Fernet

from qihe.core.config import ENV, ROOT, Settings


def initialize() -> None:
    """显式首次创建随机密钥。保留原文件才能持续访问已有卷及加密数据。"""
    if ENV.exists():
        print("已保留现有 .env")
        return
    values = {"QIHE_MODE": "LOCAL", "QIHE_FIELD_KEY": Fernet.generate_key().decode()}
    for key in (
        "QIHE_SIGNING_KEY",
        "QIHE_DB_PASSWORD",
        "QIHE_REDIS_PASSWORD",
        "QIHE_ADMIN_PASSWORD",
        "SONGYU_ADMIN_PASSWORD",
    ):
        values[key] = secrets.token_urlsafe(36)
    # 排他创建避免两个初始化过程互相覆盖口令。
    descriptor = os.open(ENV, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(descriptor, "w", encoding="utf-8", newline="\n") as target:
        target.writelines(f"{k}={v}\n" for k, v in values.items())
    print("已生成本机 .env，请妥善保管")


def migrate(config: Settings) -> None:
    """由迁移配置接收受限的目标库，始终升级到当前版，绝不执行清表。"""
    migration = Config(str(ROOT / "alembic.ini"))
    migration.attributes["settings"] = config
    command.upgrade(migration, "head")


def prepare(config: Settings) -> None:
    """仅在本机模式启动独立容器并幂等导入演示商品；任一步失败即停止。"""
    if config.mode != "LOCAL":
        raise RuntimeError("仅允许在本机模拟模式准备演示数据")
    from tools.seed import seed

    # 只传入本版数据库和缓存的两个容器变量，不让继承的同名变量覆盖文件。
    environment = {
        **os.environ,
        **{k: config.values[k] for k in ("QIHE_DB_PASSWORD", "QIHE_REDIS_PASSWORD")},
    }
    subprocess.run(
        [
            "docker",
            "compose",
            "-p",
            "qihe-v2",
            "-f",
            "compose.yaml",
            "--env-file",
            ".env",
            "up",
            "-d",
            "--wait",
            "--pull",
            "never",
        ],
        cwd=ROOT,
        check=True,
        env=environment,
    )
    migrate(config)
    asyncio.run(seed(config))


def main() -> None:
    """明确选择初始化、启动依赖、提供 HTTP 或单独执行超时补偿。"""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "action", choices=("init", "prepare", "migrate", "seed", "serve", "sandbox", "expire")
    )
    action = parser.parse_args().action
    if action == "init":
        initialize()
    elif action == "prepare":
        prepare(Settings.load())
    elif action == "migrate":
        # 单独升级，不导入任何演示资料。连接只能由本版本地受限配置提供。
        migrate(Settings.load())
    elif action == "seed":
        from tools.seed import seed

        asyncio.run(seed(Settings.load()))
    elif action in ("serve", "sandbox"):
        from qihe.main import create_app
        from tools.testing import new_sandbox

        config = Settings.load() if action == "serve" else asyncio.run(new_sandbox())
        # 禁止默认 access log 记录原始检索词、支付单号和订单路径。
        uvicorn.run(
            create_app(config), host="127.0.0.1", port=8110, access_log=False, proxy_headers=False
        )
    else:
        from qihe.services.jobs import run_once

        asyncio.run(run_once(Settings.load()))


if __name__ == "__main__":
    main()
