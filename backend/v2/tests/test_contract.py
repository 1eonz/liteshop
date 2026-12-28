"""检查真实路由注册表而非仅查看共享文档，另以回环 TCP 做原生 HTTP 启停。"""

import asyncio
import socket
from dataclasses import replace

import httpx
import uvicorn
from fastapi.openapi.utils import get_openapi

from qihe.core.config import Settings
from qihe.main import create_app
from tests.client import SPEC, Api


def test_exact_routes_and_registration() -> None:
    """71 个操作必须实际注册，覆盖素材、通知、凭证与门店跟进。非本机模式不暴露模拟支付入口。"""
    settings = Settings.load()
    expected = {
        (path, method, operation["operationId"])
        for path, methods in SPEC["paths"].items()
        for method, operation in methods.items()
    }
    assert len(expected) == 71 and len(SPEC["components"]["schemas"]) == 114
    for mode in ("LOCAL", "DISABLED", "WECHAT"):
        app = create_app(replace(settings, mode=mode))
        actual = get_openapi(title="验收", version="2", routes=app.routes)
        declaration = actual["components"]["schemas"]["AgeConfirmationCreate"]["properties"][
            "confirmed"
        ]
        assert declaration["type"] == "boolean" and declaration["enum"] == [True]
        registered = {
            (path.removeprefix("/api/v2"), method, operation["operationId"])
            for path, methods in actual["paths"].items()
            for method, operation in methods.items()
        }
        assert registered == {
            item for item in expected if mode == "LOCAL" or item[2] != "simulatePayment"
        }
        assert len(app.openapi()["paths"]) == len(actual["paths"])


async def test_real_loopback_http(settings: Settings) -> None:
    """使用系统分配的临时回环端口，避免冲突和污染演示环境，检查 Uvicorn 启停及真实 HTTP。"""
    server = uvicorn.Server(
        uvicorn.Config(
            create_app(settings),
            host="127.0.0.1",
            access_log=False,
            proxy_headers=False,
            log_config=None,
            ws="none",
        )
    )
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
        task = asyncio.create_task(server.serve(sockets=[listener]))
        try:
            async with asyncio.timeout(10):
                while not server.started:
                    if task.done():
                        await task
                        raise AssertionError("本机测试服务未启动")
                    await asyncio.sleep(0.025)
            async with httpx.AsyncClient(
                base_url=f"http://127.0.0.1:{port}/api/v2", trust_env=False
            ) as client:
                buyer = await Api(client, settings).buyer()
                order = await buyer.order(await buyer.sku())
                assert (await buyer.pay(order["id"]))["paymentStatus"] == "SUCCESS"
                assert (await client.get(f"http://127.0.0.1:{port}/health")).json() == {
                    "status": "ok"
                }
        finally:
            server.should_exit = True
            await asyncio.wait_for(task, 10)
