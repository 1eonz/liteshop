"""只核对 Redis 客户端连接参数，不访问端口，也不使用真实口令。"""

import pytest

from qihe.core.config import Settings
from qihe.core.database import cache
from qihe.core.deployment import Profile


@pytest.mark.parametrize(
    ("profile", "value", "host", "port"),
    [
        ("HOST", None, "127.0.0.1", 56380),
        ("HOST", "46380", "127.0.0.1", 46380),
        ("HOST", "1024", "127.0.0.1", 1024),
        ("HOST", "65535", "127.0.0.1", 65535),
        ("DRILL", "46380", "redis", 6379),
        ("RELEASE", "无效", "redis", 6379),
    ],
)
async def test_cache_endpoint(
    monkeypatch: pytest.MonkeyPatch, profile: Profile, value: str | None, host: str, port: int
) -> None:
    """未设置时保留旧端口。仅 HOST 读取临时配置，其他环境始终使用容器内网地址。"""
    key = "QIHE_LOCAL_REDIS_PORT"
    if value is None:
        monkeypatch.delenv(key, raising=False)
    else:
        monkeypatch.setenv(key, value)
    config = Settings("DISABLED", {"QIHE_REDIS_PASSWORD": ""}, profile=profile)
    async with cache(config) as client:
        options = client.connection_pool.connection_kwargs
        assert (options["host"], options["port"]) == (host, port)


@pytest.mark.parametrize(
    "value", ["", "1023", "65536", "046380", "+46380", "46380 ", "other:46380"]
)
def test_invalid_cache_port(monkeypatch: pytest.MonkeyPatch, value: str) -> None:
    """拒绝把地址、空格或越界数字当成端口，避免回退到非预期的本机 Redis。"""
    monkeypatch.setenv("QIHE_LOCAL_REDIS_PORT", value)
    with pytest.raises(ValueError, match="QIHE_LOCAL_REDIS_PORT"):
        cache(Settings("LOCAL", {"QIHE_REDIS_PASSWORD": ""}))
