"""跨层通用业务错误，只允许返回固定文案和公开字段名称。"""


class ApiError(Exception):
    """HTTP 层统一添加追踪号；消息不应拼接用户输入、原始异常或第三方响应。"""

    def __init__(
        self, status: int, code: int, i18n_key: str, message: str, field: str = ""
    ) -> None:
        """以 HTTP 状态区分语义，以业务编号与翻译键提供稳定处理依据。"""
        super().__init__(message)
        self.status = status
        self.code = code
        self.i18n_key = "errors." + i18n_key
        self.message = message
        self.field = field


def missing() -> ApiError:
    """越店、无权查看与不存在使用一致结果，避免泄露资源归属。"""
    return ApiError(404, 40401, "not_found", "内容不存在或暂不可见")


def forbidden() -> ApiError:
    """角色或环境不满足请求条件。"""
    return ApiError(403, 40301, "forbidden", "当前操作未获授权")


def unauthorized() -> ApiError:
    """过期、注销、无效令牌与登录失败不暴露内部原因。"""
    return ApiError(401, 40101, "session_invalid", "登录无效，请重新登录")


def invalid(field: str = "") -> ApiError:
    """非法业务入参只提示字段名。"""
    return ApiError(422, 42201, "invalid_input", "请检查填写内容", field)


def conflict(message: str = "当前状态已变化，请刷新后重新确认") -> ApiError:
    """竞争、陈旧版本和不满足的状态转换需要用户重新发起意图。"""
    return ApiError(409, 40901, "state_changed", message)


def upstream() -> ApiError:
    """网络中断和渠道状态不确定时保留原业务标识供查证。"""
    return ApiError(502, 50201, "channel_unavailable", "暂时无法核实，请稍后查询原记录")
