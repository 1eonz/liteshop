"""数据库与缓存资源的唯一入口，进程退出时统一关闭连接池。"""

from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncEngine, create_async_engine

from qihe.core.config import Settings


def database(config: Settings) -> AsyncEngine:
    """独立连接使用明确的搜索路径，禁用参数日志避免异常泄漏收件信息。"""
    return create_async_engine(
        config.database,
        pool_pre_ping=True,
        hide_parameters=True,
        connect_args={
            "server_settings": {
                "search_path": config.test_schema or "public",
                "timezone": "UTC",
                "lock_timeout": "10s",
            }
        },
    )


def cache(config: Settings) -> Redis:
    """只连本机专用 Redis，短时声明与限流键还需携带本轮前缀。"""
    return Redis(
        host="127.0.0.1",
        port=56380,
        password=config.values["QIHE_REDIS_PASSWORD"],
        socket_connect_timeout=2,
        socket_timeout=3,
        decode_responses=True,
    )
