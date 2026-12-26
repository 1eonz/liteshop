"""每个测试使用全新 PostgreSQL schema 和 Redis 前缀，不截断、不复用演示数据。"""

from collections.abc import AsyncIterator

import httpx
import pytest

from qihe.core.config import Settings
from qihe.main import create_app
from qihe.services.context import Runtime
from tests.client import Api
from tools.testing import new_sandbox


@pytest.fixture
async def settings() -> Settings:
    """显式运行真实迁移和幂等种子，避免单测仅依赖内存模拟。"""
    return await new_sandbox()


@pytest.fixture
async def running(settings: Settings) -> AsyncIterator[tuple[Api, Runtime]]:
    """关闭定时循环，超时与补偿由测试精确触发。"""
    app = create_app(settings, background=False)
    async with app.router.lifespan_context(app):
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(
            transport=transport, base_url="http://127.0.0.1:8110/api/v2"
        ) as client:
            yield Api(client, settings), app.state.runtime


@pytest.fixture
def api(running: tuple[Api, Runtime]) -> Api:
    """提供不带初始登录凭据的客户端。"""
    return running[0]


@pytest.fixture
def runtime(running: tuple[Api, Runtime]) -> Runtime:
    """只在需要触发任务或核对持久化副作用的场景使用。"""
    return running[1]
