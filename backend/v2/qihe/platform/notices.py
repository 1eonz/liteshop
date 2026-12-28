"""只支持本机服务通知替身，未配置真实发送能力，接口刻意不接收手机号和商品信息。"""

from typing import Literal

from qihe.core.config import Settings
from qihe.schemas.care import DeliveryState, NoticeKind


def offline(settings: Settings) -> bool:
    """演示与隔离测试才允许模拟，正式和演练容器都不触发外部发送。"""
    return settings.profile == "HOST" and (settings.mode == "LOCAL" or bool(settings.test_schema))


def deliver(
    settings: Settings, kind: NoticeKind, channel: Literal["SUBSCRIBE", "SMS"]
) -> DeliveryState:
    """仅执行离线模拟。没有外部网络副作用，返回值永远不能作为真实触达凭证。"""
    return "SIMULATED" if offline(settings) else "DISABLED"
