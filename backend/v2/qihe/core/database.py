"""数据库与缓存资源的唯一入口，进程退出时统一关闭连接池。"""

import os
import re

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


def _local_redis_port() -> int:
    """只在创建本机连接池时读取端口。Windows 保留默认端口时，可在当前终端指定备用映射。"""
    raw = os.environ.get("QIHE_LOCAL_REDIS_PORT", "56380")
    # 禁止前导零、符号、空白与 URL。错误配置立即失败，避免误连其他本机服务。
    if not re.fullmatch(r"[1-9][0-9]{3,4}", raw) or not 1024 <= int(raw) <= 65535:
        raise ValueError("QIHE_LOCAL_REDIS_PORT 须为 1024 到 65535 的十进制端口")
    return int(raw)


def cache(config: Settings) -> Redis:
    """宿主机只连接回环地址。演练和发布固定走容器内网，忽略宿主机端口变量。"""
    host = config.profile == "HOST"
    return Redis(
        host="127.0.0.1" if host else "redis",
        port=_local_redis_port() if host else 6379,
        password=config.values["QIHE_REDIS_PASSWORD"],
        socket_connect_timeout=2,
        socket_timeout=3,
        decode_responses=True,
    )
