"""微信支付 v3 异步 SDK 适配层。直接商户公钥模式，外部数据先验签再做业务字段核对。"""

import json
import secrets
import time
from collections.abc import AsyncIterator, Awaitable
from contextlib import asynccontextmanager
from datetime import datetime
from typing import Any, Protocol, cast
from urllib.parse import urlsplit

from httpx import AsyncClient, Request, Response
from wechatpayv3.async_ import AsyncWeChatPay, WeChatPayType  # type: ignore[import-untyped]

from qihe.core.config import Settings
from qihe.core.deployment import CALLBACK
from qihe.core.errors import forbidden, upstream
from qihe.platform.channel import RefundResult, Trade
from qihe.platform.mini_program import MiniProgram
from qihe.schemas.orders import WechatPaymentArgs

type Reply = tuple[int, str | bytes]


class PaymentSDK(Protocol):
    """约束不带类型声明的 SDK 调用面，外部原始数据仅允许留在平台层。"""

    async def pay(self, **kwargs: object) -> Reply:
        """创建直连小程序支付。"""
        ...

    async def query(self, **kwargs: object) -> Reply:
        """按商户支付单号查证。"""
        ...

    async def close(self, **kwargs: object) -> Reply:
        """向微信请求关单。"""
        ...

    async def refund(self, **kwargs: object) -> Reply:
        """申请原路退回。"""
        ...

    async def query_refund(self, **kwargs: object) -> Reply:
        """核对微信退款结果。"""
        ...

    def sign(self, data: list[str]) -> str:
        """商户私钥签名小程序调起参数。"""
        ...

    def callback(self, headers: dict[str, str], body: bytes) -> dict[str, Any] | None:
        """验签成功才解密通知资源。"""
        ...


async def _call(
    operation: Awaitable[Reply], *, absent: str = "", empty: bool = False
) -> dict[str, Any]:
    """SDK 已校验成功响应的签名。错误响应不能被当成入账或关单依据。"""
    try:
        status, raw = await operation
        if status == 204 and empty:
            return {}
        data = json.loads(raw)
    except Exception:
        # SDK 的签名、协议和网络异常均可能带上游原文，禁止向外透传。
        raise upstream() from None
    if not isinstance(data, dict):
        raise upstream()
    if status == 404 and absent and data.get("code") == absent:
        return {}
    if status != 200 or not data:
        raise upstream()
    return data


def _fresh(value: str) -> bool:
    """微信回调与响应的时间戳误差不得超过 5 分钟，避免接纳过时状态。"""
    return (
        value.isascii()
        and value.isdecimal()
        and len(value) <= 12
        and abs(time.time() - int(value)) <= 300
    )


class Wechat(MiniProgram):
    """组合小程序与微信支付，支付结果按应用、商户、订单、买家、币种和金额逐项核验。"""

    def __init__(self, client: AsyncClient, settings: Settings, sdk: PaymentSDK) -> None:
        """只接收当前应用的 SDK 和公钥 ID；本机模式不实例化。"""
        values = settings.values
        super().__init__(
            client, values["WX_APP_ID"], values["WX_APP_SECRET"], values["WX_MERCHANT_ID"]
        )
        self._sdk = sdk
        self._key_id = values["WX_PUBLIC_KEY_ID"]
        self._notify = values["WX_NOTIFY_URL"]

    async def prepay(self, reference: str, amount: int, openid: str, expires: datetime) -> str:
        """将后台金额和时限签入预支付单，不使用用户传入的金额或身份。"""
        result = await _call(
            self._sdk.pay(
                description="门店订单",
                out_trade_no=reference,
                amount={"total": amount, "currency": "CNY"},
                payer={"openid": openid},
                notify_url=self._notify,
                time_expire=expires.isoformat(timespec="seconds"),
            )
        )
        prepay = result.get("prepay_id")
        if not isinstance(prepay, str) or not prepay:
            raise upstream()
        return prepay

    def sign(self, prepay_id: str) -> WechatPaymentArgs:
        """每次调起生成新时间戳和随机串，重用原预支付单。"""
        stamp = str(int(time.time()))
        nonce = secrets.token_hex(16)
        package = "prepay_id=" + prepay_id
        signature = self._sdk.sign([self.app_id, stamp, nonce, package])
        return WechatPaymentArgs(
            time_stamp=stamp, nonce_str=nonce, package=package, pay_sign=signature
        )

    def _trade(self, data: dict[str, Any]) -> Trade:
        """提取经核验的直连交易，不允许只用 SUCCESS 字符串推进订单。"""
        reference = data.get("out_trade_no")
        state = data.get("trade_state")
        if (
            not isinstance(reference, str)
            or not reference
            or data.get("mchid") != self.merchant
            or data.get("appid") != self.app_id
        ):
            raise forbidden()
        if state == "CLOSED":
            return Trade(reference, "CLOSED")
        if state in ("NOTPAY", "USERPAYING"):
            return Trade(reference, "NOTPAY" if state == "NOTPAY" else "PENDING")
        if state != "SUCCESS" or data.get("trade_type") != "JSAPI":
            raise upstream()
        amount = data.get("amount")
        payer = data.get("payer")
        transaction = data.get("transaction_id")
        if (
            not isinstance(amount, dict)
            or type(amount.get("total")) is not int
            or amount["total"] <= 0
            or amount.get("currency") != "CNY"
            or not isinstance(payer, dict)
            or not isinstance(payer.get("openid"), str)
            or not payer["openid"]
            or not isinstance(transaction, str)
            or not transaction
        ):
            raise forbidden()
        return Trade(reference, "SUCCESS", transaction, amount["total"], payer["openid"])

    async def query(self, reference: str) -> Trade:
        """只接受匹配原商户订单号的响应，不将未知状态推断为失败。"""
        result = await _call(self._sdk.query(out_trade_no=reference), absent="ORDER_NOT_EXIST")
        if not result:
            return Trade(reference, "ABSENT")
        if result.get("out_trade_no") != reference:
            raise forbidden()
        return self._trade(result)

    async def close(self, reference: str) -> None:
        """关单由调用方再次查证，单凭 HTTP 204 不释放库存。"""
        await _call(self._sdk.close(out_trade_no=reference), empty=True)

    def callback(self, headers: dict[str, str], body: bytes) -> Trade:
        """只接受当前公钥 ID、时间窗内的原始通知，SDK 完成验签与 GCM 解密。"""
        expected = "WECHATPAY2-SHA256-RSA2048"
        if (
            headers.get("wechatpay-serial") != self._key_id
            or not _fresh(headers.get("wechatpay-timestamp", ""))
            or headers.get("wechatpay-signature-type", expected) != expected
            or not headers.get("wechatpay-signature")
            or not headers.get("wechatpay-nonce")
        ):
            raise forbidden()
        signed = {k: v for k, v in headers.items() if k.startswith("wechatpay-")}
        signed["wechatpay-signature-type"] = expected
        try:
            event = self._sdk.callback(signed, body)
        except Exception:
            raise forbidden() from None
        if not event or event.get("event_type") != "TRANSACTION.SUCCESS":
            raise forbidden()
        data = event.get("resource")
        if not isinstance(data, dict) or data.get("trade_state") != "SUCCESS":
            raise forbidden()
        return self._trade(data)

    async def refund(
        self,
        reference: str,
        transaction: str,
        amount: int,
        query: bool,
        *,
        total: int | None = None,
    ) -> RefundResult:
        """分开核验原单支付总分与本次申请金额，禁止将部分退款当作原单总额。"""
        original = amount if total is None else total
        if not 0 < amount <= original:
            raise forbidden()
        if query:
            result = await _call(
                self._sdk.query_refund(out_refund_no=reference), absent="RESOURCE_NOT_EXISTS"
            )
        else:
            result = await _call(
                self._sdk.refund(
                    out_refund_no=reference,
                    transaction_id=transaction,
                    amount={"total": original, "refund": amount, "currency": "CNY"},
                )
            )
        if not result:
            return RefundResult("ABSENT")
        money = result.get("amount")
        channel_id = result.get("refund_id")
        if (
            result.get("out_refund_no") != reference
            or result.get("transaction_id") != transaction
            or not isinstance(money, dict)
            or type(money.get("refund")) is not int
            or money.get("refund") != amount
            or type(money.get("total")) is not int
            or money.get("total") != original
            or money.get("currency", "CNY") != "CNY"
            or not isinstance(channel_id, str)
            or not channel_id
        ):
            raise forbidden()
        if result.get("status") == "SUCCESS":
            return RefundResult("SUCCESS", channel_id)
        if result.get("status") == "PROCESSING":
            return RefundResult("PENDING", channel_id)
        raise upstream()


async def _restrict_request(request: Request) -> None:
    """公钥模式不允许 SDK 自动下载证书或调用支付、退款之外的地址。"""
    if (
        request.url.scheme != "https"
        or request.url.host != "api.mch.weixin.qq.com"
        or not request.url.path.startswith(("/v3/pay/transactions/", "/v3/refund/domestic/refunds"))
    ):
        raise forbidden()


@asynccontextmanager
async def open_wechat(config: Settings) -> AsyncIterator[Wechat]:
    """只有显式微信模式且公钥资料完整才创建 SDK；SDK 类本身不写原始日志。"""
    values = config.values
    if config.mode != "WECHAT" or not values["WX_PUBLIC_KEY_ID"].startswith("PUB_KEY_ID_"):
        raise RuntimeError("必须使用微信支付公钥模式")
    notify = urlsplit(values["WX_NOTIFY_URL"])
    if (
        notify.scheme != "https"
        or not notify.hostname
        or notify.path != CALLBACK
        or notify.username is not None
        or notify.password is not None
        or notify.query
        or notify.fragment
        or len(values["WX_API_V3_KEY"].encode()) != 32
    ):
        raise RuntimeError("微信支付通知地址或密钥格式无效")

    async def restrict_response(response: Response) -> None:
        """阻止 SDK 对陌生公钥自动拉取证书，响应签名仍由 SDK 严格校验。"""
        if response.is_success and (
            response.headers.get("wechatpay-serial") != values["WX_PUBLIC_KEY_ID"]
            or not _fresh(response.headers.get("wechatpay-timestamp", ""))
        ):
            raise forbidden()

    sdk = AsyncWeChatPay(
        wechatpay_type=WeChatPayType.MINIPROG,
        mchid=values["WX_MERCHANT_ID"],
        private_key=values["WX_PRIVATE_KEY"],
        cert_serial_no=values["WX_CERT_SERIAL"],
        appid=values["WX_APP_ID"],
        apiv3_key=values["WX_API_V3_KEY"],
        public_key=values["WX_PUBLIC_KEY"],
        public_key_id=values["WX_PUBLIC_KEY_ID"],
        timeout=(3, 8),
    )
    # 2.0.4 没有公开 transport 配置。固定该版本，在首次调用前为 SDK 的 httpx 客户端约束请求和响应。
    async with sdk, AsyncClient(timeout=8, trust_env=False, follow_redirects=False) as client:
        payment_client = cast(AsyncClient, sdk._core._client)
        payment_client.event_hooks = {
            "request": [_restrict_request],
            "response": [restrict_response],
        }
        yield Wechat(client, config, sdk)
