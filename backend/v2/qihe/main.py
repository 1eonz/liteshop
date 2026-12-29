"""本机 FastAPI 入口，独立管理连接池、平台适配、路由和定时补偿的生命周期。"""

import asyncio
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager, suppress
from typing import Any

import structlog
import yaml
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from starlette.datastructures import MutableHeaders
from starlette.exceptions import HTTPException
from starlette.types import Message, Receive, Scope, Send

from qihe.api import (
    artwork,
    books,
    care,
    checkout,
    fulfillment,
    http,
    marketing,
    merchandise,
    operations,
    orders,
    previews,
    staff,
    storefront,
    supply,
)
from qihe.api.dependencies import runtime
from qihe.core.config import ROOT, Settings
from qihe.platform.channel import Channel
from qihe.services.jobs import monitor
from qihe.services.runtime import open_runtime, ready


class QiheApp(FastAPI):
    """使用共享的 v2 契约作为文档，独立回归测试核对实际路由和真实响应。"""

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        """在 HTTP 出口统一保护业务、预检、提前拒绝及框架错误响应，保持启动和退出事件原样。"""
        if scope["type"] != "http":
            await super().__call__(scope, receive, send)
            return

        async def send_private(message: Message) -> None:
            """仅在发头时覆盖三项策略，保留跨域许可、请求标识和后续流式正文。"""
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                headers["Cache-Control"] = "private, no-store"
                headers["X-Content-Type-Options"] = "nosniff"
                headers["Referrer-Policy"] = "no-referrer"
            await send(message)

        await super().__call__(scope, receive, send_private)

    def openapi(self) -> dict[str, Any]:
        """本机外的模式不展示或注册支付模拟接口。"""
        if self.openapi_schema is None:
            path = ROOT.parents[1] / "docs/api-contracts/v2/openapi.yaml"
            spec: dict[str, Any] = yaml.safe_load(path.read_text(encoding="utf-8"))
            if self.state.mode != "LOCAL":
                del spec["paths"]["/local/payments/{paymentId}/results"]
            self.openapi_schema = spec
        return self.openapi_schema


def create_app(
    config: Settings | None = None, *, channel: Channel | None = None, background: bool = True
) -> FastAPI:
    """启动工厂。默认读取本目录配置，测试使用独立 schema 和离线适配。"""
    settings = config or Settings.load()
    # httpx 的 INFO 记录会包含微信登录 code 或令牌，统一禁止协议层原始访问日志。
    for name in ("httpx", "httpcore", "uvicorn.access"):
        logging.getLogger(name).setLevel(logging.WARNING)
    structlog.configure(
        processors=[
            structlog.processors.TimeStamper(fmt="iso"),
            structlog.processors.JSONRenderer(),
        ]
    )

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        """连接可用后再开启补偿，退出先停止任务以免连接池被提前释放。"""
        async with open_runtime(settings, channel) as services:
            await ready(services)
            app.state.runtime = services
            task = asyncio.create_task(monitor(services)) if background else None
            try:
                yield
            finally:
                if task:
                    task.cancel()
                    with suppress(asyncio.CancelledError):
                        await task

    app = QiheApp(
        title="栖和独立服务",
        lifespan=lifespan,
        docs_url=None,
        redoc_url=None,
        redirect_slashes=False,
    )
    app.state.mode = settings.mode
    app.add_exception_handler(RequestValidationError, http.public_error)
    app.add_exception_handler(HTTPException, http.public_error)
    app.state.origins = settings.origins
    # 实际请求产生的鉴权或交易错误也要带上获准站点的 CORS 响应头，前端才能读取并处理。
    app.middleware("http")(http.guard)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.origins,
        allow_methods=["GET", "POST", "PUT", "DELETE"],
        allow_headers=[
            "Authorization",
            "Content-Type",
            "X-Shop-Code",
            "X-Request-Id",
            "X-Age-Pass",
        ],
        expose_headers=["X-Request-Id"],
    )
    # Host 与 Origin 均需在预检响应前核实，避免重复字段在不同中间件被解释为不同来源。
    app.add_middleware(http.HostGuard, host=settings.host)
    for router in (
        storefront.router,
        checkout.router,
        orders.router,
        operations.router,
        staff.router,
        merchandise.router,
        fulfillment.router,
        books.router,
        care.router,
        artwork.router,
        supply.router,
        marketing.router,
        previews.router,
    ):
        app.include_router(router, prefix="/api/v2")
    if settings.mode == "LOCAL":
        app.include_router(orders.local_router, prefix="/api/v2")

    @app.get("/health", include_in_schema=False)
    async def health(request: Request) -> dict[str, str]:
        """只返回当前实例数据库和缓存可用性，不泄漏连接或配置细节。"""
        await ready(runtime(request))
        return {"status": "ok"}

    @app.get("/ready", include_in_schema=False)
    async def readiness(request: Request) -> dict[str, str]:
        """在接受流量前确认本版迁移、数据库和缓存均可用，失败由中间件统一返回 503。"""
        await ready(runtime(request))
        return {"status": "ready"}

    return app
