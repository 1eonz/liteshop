"""异步迁移只连接本版数据库；测试使用同一迁移和本轮独立 schema。"""

import asyncio

from alembic import context
from sqlalchemy import Connection

from qihe.core.config import Settings
from qihe.core.database import database
from qihe.models import (  # noqa: F401  注册映射
    care,
    catalog,
    checkout,
    funds,
    identity,
    marketing,
    orders,
    previews,
    profits,
    store_pages,
    supply,
)
from qihe.models.base import Base


def run_migrations(connection: Connection) -> None:
    """同一事务里应用版本；失败时 PostgreSQL 回滚建表和版本号。"""
    context.configure(connection=connection, target_metadata=Base.metadata, compare_type=True)
    with context.begin_transaction():
        context.run_migrations()


async def run_online() -> None:
    """不接收外部 URL，避免自动生成或迁移误连其他工程。"""
    settings = context.config.attributes.get("settings") or Settings.load()
    engine = database(settings)
    try:
        async with engine.connect() as connection:
            await connection.run_sync(run_migrations)
    finally:
        await engine.dispose()


asyncio.run(run_online())
