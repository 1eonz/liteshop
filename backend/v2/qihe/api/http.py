"""请求标识、来源限制、脱敏记录和统一错误信封。任何错误都不回显输入或第三方原文。"""

import re
from uuid import UUID, uuid4

import structlog
from fastapi import Request, Response
from fastapi.responses import JSONResponse
from redis.exceptions import RedisError
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from starlette.datastructures import Headers
from starlette.exceptions import HTTPException
from starlette.middleware.base import RequestResponseEndpoint
from starlette.types import ASGIApp, Receive, Scope, Send

from qihe.core.deployment import CALLBACK
from qihe.core.errors import ApiError, conflict, forbidden, invalid
from qihe.schemas.common import ApiErrorResponse

log = structlog.get_logger()


def valid_origin(headers: Headers, allowed: tuple[str, ...]) -> bool:
    """原生请求无需 Origin。浏览器必须只发送一个精确匹配的来源，重复和空值均拒绝。"""
    origins = headers.getlist("origin")
    return not origins or (len(origins) == 1 and origins[0] in allowed)


class HostGuard:
    """在 CORS 预检及业务路由前检查唯一 Host，忽略所有代理转交的替代主机头。"""

    def __init__(self, app: ASGIApp, host: str) -> None:
        """发布只接受核准域名和默认 HTTPS 端口，本机保留临时回环端口。"""
        self.app = app
        self.host = host

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        """重复主机、错误端口或其他主机均原地拒绝，不生成重定向。"""
        if scope["type"] == "http":
            headers = Headers(scope=scope)
            hosts = headers.getlist("host")
            host = hosts[0].lower() if len(hosts) == 1 else ""
            if self.host:
                valid = host in (self.host, f"{self.host}:443")
            else:
                valid = bool(re.fullmatch(r"(?:127\.0\.0\.1|localhost)(?::[0-9]{1,5})?", host))
            if not valid:
                await Response(status_code=400)(scope, receive, send)
                return
            if scope["method"] == "OPTIONS" and not valid_origin(
                headers, scope["app"].state.origins
            ):
                await Response(status_code=403)(scope, receive, send)
                return
        await self.app(scope, receive, send)


def error_response(request: Request, error: ApiError) -> Response:
    """只输出约定的公共错误字段。微信回调失败使用平台可识别的失败应答。"""
    if request.url.path == CALLBACK:
        return JSONResponse({"code": "FAIL", "message": "未接受通知"}, status_code=error.status)
    data = ApiErrorResponse(
        code=error.code,
        message=error.message,
        i18n_key=error.i18n_key,
        request_id=request.state.request_id,
        field=error.field,
    )
    return JSONResponse(data.model_dump(mode="json"), status_code=error.status)


async def public_error(request: Request, error: Exception) -> Response:
    """对参数校验和路由错误统一脱敏，避免 Pydantic 把口令或无效地址回显给浏览器。"""
    if isinstance(error, HTTPException):
        return error_response(
            request, ApiError(error.status_code, 40402, "route_unavailable", "接口暂不可用")
        )
    return error_response(request, invalid())


def _identify(request: Request) -> None:
    """只接受唯一且格式正确的 UUID；非法请求也分配独立的服务端追踪号。"""
    request.state.user_id = "guest"
    request.state.request_id = uuid4()
    request.state.valid_intent = False
    values = request.headers.getlist("x-request-id")
    if len(values) != 1:
        return
    try:
        parsed = UUID(values[0])
    except ValueError:
        return
    if str(parsed) == values[0].lower():
        request.state.request_id = parsed
        request.state.valid_intent = True


async def guard(request: Request, call_next: RequestResponseEndpoint) -> Response:
    """只记录静态动作和内部引用，日志不含 URL、搜索词、请求正文或令牌。"""
    _identify(request)
    failure = ""
    try:
        if not valid_origin(request.headers, request.app.state.origins):
            raise forbidden()
        for header in ("authorization", "x-age-pass", "x-shop-code"):
            if len(request.headers.getlist(header)) > 1:
                raise invalid()
        if request.method == "POST" and request.url.path == "/api/v2/admin/artworks":
            # 固定长度 JSON 上传为原图字符串留 4 KiB 字段空间，拒绝无界分块请求。
            lengths = request.headers.getlist("content-length")
            if (
                len(lengths) != 1
                or not re.fullmatch(r"[0-9]{1,7}", lengths[0])
                or int(lengths[0]) > 1048576 + 4096
                or "transfer-encoding" in request.headers
            ):
                raise invalid("content")
        response = await call_next(request)
    except ApiError as error:
        response = error_response(request, error)
    except IntegrityError:
        response = error_response(request, conflict())
    except (SQLAlchemyError, RedisError, OSError) as error:
        failure = type(error).__name__
        response = error_response(
            request, ApiError(503, 50301, "unavailable", "服务暂时不可用，请稍后重试")
        )
    except Exception as error:
        # 未知异常也不记录 traceback 中可能附带的请求参数或渠道报文。
        failure = type(error).__name__
        response = error_response(request, ApiError(500, 50001, "internal", "处理失败，请稍后查询"))
    if response.status_code >= 500:
        request.app.state.runtime.incidents.record(
            "http_failure", request.state.request_id, response.status_code
        )
    response.headers["Cache-Control"] = "private, no-store"
    response.headers["X-Request-Id"] = str(request.state.request_id)
    log.info(
        "http_request",
        request_id=str(request.state.request_id),
        user_id=request.state.user_id,
        action=getattr(request.scope.get("route"), "operation_id", None),
        status=response.status_code,
        failure=failure,
    )
    return response
