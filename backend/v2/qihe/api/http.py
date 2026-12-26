"""请求标识、来源限制、脱敏记录和统一错误信封。任何错误都不回显输入或第三方原文。"""

from uuid import UUID, uuid4

import structlog
from fastapi import Request, Response
from fastapi.responses import JSONResponse
from redis.exceptions import RedisError
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from starlette.exceptions import HTTPException
from starlette.middleware.base import RequestResponseEndpoint

from qihe.core.config import LOCAL_ORIGINS
from qihe.core.errors import ApiError, conflict, forbidden, invalid
from qihe.schemas.common import ApiErrorResponse

log = structlog.get_logger()


def error_response(request: Request, error: ApiError) -> Response:
    """只输出约定的公共错误字段。微信回调失败使用平台可识别的失败应答。"""
    if request.url.path == "/api/v2/payments/wechat/callback":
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
        origin = request.headers.get("origin")
        if origin and origin not in LOCAL_ORIGINS:
            raise forbidden()
        for header in ("authorization", "x-age-pass", "x-shop-code"):
            if len(request.headers.getlist(header)) > 1:
                raise invalid()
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
