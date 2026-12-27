"""只启动回环错误收集替身，核对 Sentry 入站格式和失败后的继续投递，不连接任何外部服务。"""

import asyncio
import json
from uuid import uuid4

import pytest

from qihe.core import incidents
from qihe.core.incidents import Incidents, destination
from qihe.repositories import identity
from qihe.services.context import Runtime
from tests.client import Api


async def test_redacted_loopback_and_recovery(
    api: Api, runtime: Runtime, monkeypatch: pytest.MonkeyPatch, capfd: pytest.CaptureFixture[str]
) -> None:
    """真实 HTTP 依次遇到接收端错误、无响应、恢复，订单服务不能回显标记或串发原始请求。"""
    marker = uuid4().hex
    key = uuid4().hex
    received: list[tuple[bytes, bytes]] = []

    async def collect(reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        """按 HTTP 长度收齐 Envelope；第二次等待客户端超时主动断开，第三次正常确认。"""
        try:
            head = await reader.readuntil(b"\r\n\r\n")
            size = next(
                int(line.split(b":")[1])
                for line in head.lower().splitlines()
                if line.startswith(b"content-length:")
            )
            received.append((head, await reader.readexactly(size)))
            if len(received) == 2:
                await reader.read()
                return
            status = b"503 Unavailable" if len(received) == 1 else b"200 OK"
            writer.write(
                b"HTTP/1.1 " + status + b"\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
            )
            await writer.drain()
        finally:
            writer.close()
            await writer.wait_closed()

    async def fail(*args: object, **kwargs: object) -> None:
        """模拟依赖不可用；异常、业务头与请求正文均含同一敏感标记。"""
        raise OSError(marker)

    assert runtime.incidents.target is None
    server = await asyncio.start_server(collect, "127.0.0.1", 0)
    port = server.sockets[0].getsockname()[1]
    target = destination("DRILL", f"http://{key}@127.0.0.1:{port}/42")
    reporter = runtime.incidents = Incidents(target)
    monkeypatch.setattr(identity, "store", fail)
    monkeypatch.setattr(incidents, "TIMEOUT_SECONDS", 0.4)
    traces = []
    async with server:
        for _ in range(3):
            response = await api.with_headers(Authorization="Bearer " + marker).post(
                "/sessions", {"mode": "LOCAL", "code": marker}, status=503
            )
            traces.append(response["requestId"])
            assert marker not in str(response)
        await asyncio.wait_for(reporter.pending.join(), 3)
        await reporter.close()
    assert len(received) == len(traces) == 3 and reporter.worker is None
    for (head, payload), trace in zip(received, traces, strict=True):
        assert head.startswith(b"POST /api/42/envelope/ HTTP/1.1")
        assert b"application/x-sentry-envelope" in head and key.encode() in head
        assert marker.encode() not in head + payload and key.encode() not in payload
        header, item, body = [json.loads(line) for line in payload.splitlines()]
        assert header["event_id"] == body["event_id"] and item == {"type": "event"}
        assert body["message"] == "http_failure" and body["tags"] == {"status": "503"}
        assert body["extra"] == {"request_id": trace}
        assert not {"request", "exception", "user", "breadcrumbs", "contexts"} & body.keys()
    captured = capfd.readouterr()
    logs = captured.out + captured.err
    assert logs.count("incident_unavailable") == 2 and marker not in logs and key not in logs


async def test_bounded_delivery_and_shutdown(monkeypatch: pytest.MonkeyPatch) -> None:
    """即使收集器一直不可用，业务线程不等待满队列，退出按时限取消后台发送。"""
    reporter = Incidents(destination("DRILL", f"http://{uuid4().hex}@127.0.0.1:65535/1"))

    async def blocked(*args: object) -> None:
        """用永不返回的测试替身验证关闭时会取消等待，不发出网络请求。"""
        await asyncio.Event().wait()

    monkeypatch.setattr(reporter, "_deliver", blocked)
    monkeypatch.setattr(incidents, "TIMEOUT_SECONDS", 0.05)
    for _ in range(incidents.MAX_PENDING + 2):
        reporter.record("reconcile_unavailable", uuid4())
    assert reporter.pending.qsize() == incidents.MAX_PENDING
    await asyncio.wait_for(reporter.close(), 1)
    assert reporter.worker is None
