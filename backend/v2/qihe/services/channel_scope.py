"""原交易渠道校验。配置轮换时可查历史，不允许新应用或新商户接管旧单。"""

from qihe.core.config import Settings
from qihe.core.errors import conflict
from qihe.repositories.orders import Order

HOLD_REASON = "原交易渠道无法核实，请联系门店按原渠道核对"


def identity(config: Settings) -> tuple[str, str]:
    """微信配置必须同时提供应用和直连商户号。这里只使用公开标识，不入库商户证书或密钥。"""
    app = config.values.get("WX_APP_ID", "")
    merchant = config.values.get("WX_MERCHANT_ID", "")
    if not app.strip() or not merchant.strip():
        raise conflict(HOLD_REASON)
    return app, merchant


def matches(config: Settings, order: Order) -> bool:
    """演示单只匹配本机模式。历史微信单任一身份缺失都需要单独核查。"""
    if config.mode != order.mode or order.mode == "DISABLED":
        return False
    if order.mode == "LOCAL":
        return True
    app = order.wechat_app_id
    merchant = order.wechat_merchant_id
    return bool(
        app
        and app.strip()
        and merchant
        and merchant.strip()
        and app == config.values.get("WX_APP_ID")
        and merchant == config.values.get("WX_MERCHANT_ID")
    )


def require(config: Settings, order: Order) -> None:
    """拒绝任何会写入平台或改变交易、履约状态的错配操作。"""
    if not matches(config, order):
        raise conflict(HOLD_REASON)
