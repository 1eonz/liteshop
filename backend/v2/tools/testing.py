"""为 pytest 和本机浏览器验收分别创建全新的临时命名空间，绝不清理既有数据。"""

import asyncio
from dataclasses import replace
from uuid import uuid4

from sqlalchemy import text
from sqlalchemy.schema import CreateSchema

from qihe.core.config import Settings
from qihe.core.database import database
from tools.local import migrate
from tools.seed import seed


async def new_sandbox(*, with_samples: bool = True) -> Settings:
    """在本机同一新版容器创建独立测试库；测试轮次以唯一 schema 和 Redis 前缀隔离。"""
    demo = Settings.load()
    if demo.mode != "LOCAL":
        raise RuntimeError("测试只允许本机模拟模式")
    test = replace(demo, test_schema=f"test_{uuid4().hex}")
    # CREATE DATABASE 要求事务外执行；会话锁只保护并行测试首建库，连接池随后销毁。
    admin = database(demo).execution_options(isolation_level="AUTOCOMMIT")
    try:
        async with admin.connect() as connection:
            await connection.execute(text("SELECT pg_advisory_lock(554608110)"))
            try:
                if not await connection.scalar(
                    text("SELECT 1 FROM pg_database WHERE datname='qihe_v2_test'")
                ):
                    await connection.execute(text("CREATE DATABASE qihe_v2_test"))
            finally:
                await connection.execute(text("SELECT pg_advisory_unlock(554608110)"))
    finally:
        await admin.dispose()
    engine = database(test)
    try:
        async with engine.begin() as connection:
            await connection.execute(CreateSchema(test.test_schema))
    finally:
        await engine.dispose()
    # Alembic 自行创建事件循环，因此放在独立线程，避免与 pytest 的循环嵌套。
    await asyncio.to_thread(migrate, test)
    # 开店验收显式要求空库，其他既有场景继续使用独立的两店演示数据。
    if with_samples:
        await seed(test)
    return test
