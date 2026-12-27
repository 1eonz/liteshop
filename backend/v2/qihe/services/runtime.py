"""共享运行时和渠道生命周期。默认本机模式不会实例化微信 SDK 或启动任何平台连接。"""

from collections.abc import AsyncIterator, Awaitable
from contextlib import AsyncExitStack, asynccontextmanager
from typing import cast

from qihe.core.config import Settings
from qihe.core.deployment import release_shops
from qihe.platform.channel import Channel
from qihe.repositories.base import ping
from qihe.repositories.identity import conflicting_store, outside_storefront
from qihe.services.context import Runtime


async def ready(runtime: Runtime) -> None:
    """检查隔离数据库和 Redis；任一不可用则服务不能接受交易。"""
    async with runtime.sessions() as db:
        await ping(db)
        config = runtime.config
        if config.profile != "HOST" and await conflicting_store(
            db,
            config.profile == "DRILL",
            config.values.get("WX_APP_ID"),
            config.values.get("WX_MERCHANT_ID"),
        ):
            raise OSError("当前门店与运行环境不符")
        if config.profile == "RELEASE" and await outside_storefront(
            db, release_shops(config.values)
        ):
            raise OSError("发布清单遗漏已开门店")
    await cast(Awaitable[bool], runtime.cache.ping())


@asynccontextmanager
async def open_runtime(config: Settings, channel: Channel | None = None) -> AsyncIterator[Runtime]:
    """测试可注入离线替身，应用退出时先释放内部连接池，再退出渠道上下文。"""
    async with AsyncExitStack() as resources:
        if config.mode == "WECHAT" and channel is None:
            from qihe.platform.wechat import open_wechat

            channel = await resources.enter_async_context(open_wechat(config))
        runtime = Runtime(config, channel)
        resources.push_async_callback(runtime.close)
        yield runtime
