"""真实异步 SDK 的离线协议互通检查。密钥在测试内临时生成，HTTP 传输层全部替换。"""

import asyncio
import json
import secrets
import time
from base64 import b64decode, b64encode
from dataclasses import dataclass, replace
from datetime import timedelta
from uuid import uuid4

import httpx
import pytest
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding, rsa
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from qihe.core.config import Settings
from qihe.core.errors import ApiError
from qihe.models.base import now
from qihe.platform.mini_program import MiniProgram
from qihe.platform.wechat import _restrict_request, open_wechat
from qihe.schemas.orders import Shipment
from tests.client import Json


@dataclass(repr=False)
class Keys:
    """仅用于离线自签测试，商户签名与微信平台签名使用不同的临时密钥。"""

    merchant: rsa.RSAPrivateKey
    platform: rsa.RSAPrivateKey
    settings: Settings

    def signed(self, body: bytes) -> dict[str, str]:
        """模拟平台响应签名，严格使用原始请求字节。"""
        stamp = str(int(time.time()))
        nonce = uuid4().hex
        message = f"{stamp}\n{nonce}\n".encode() + body + b"\n"
        signature = self.platform.sign(message, padding.PKCS1v15(), hashes.SHA256())
        return {
            "wechatpay-timestamp": stamp,
            "wechatpay-nonce": nonce,
            "wechatpay-signature": b64encode(signature).decode(),
            "wechatpay-signature-type": "WECHATPAY2-SHA256-RSA2048",
            "wechatpay-serial": self.settings.values["WX_PUBLIC_KEY_ID"],
        }

    def callback(self, trade: Json) -> tuple[dict[str, str], bytes]:
        """按微信通知格式对一次性测试资源加密后签名，SDK 负责验证和解密。"""
        key = self.settings.values["WX_API_V3_KEY"].encode()
        nonce = secrets.token_hex(6)
        ciphertext = AESGCM(key).encrypt(nonce.encode(), json.dumps(trade).encode(), b"transaction")
        body = json.dumps(
            {
                "event_type": "TRANSACTION.SUCCESS",
                "resource_type": "encrypt-resource",
                "resource": {
                    "nonce": nonce,
                    "associated_data": "transaction",
                    "algorithm": "AEAD_AES_256_GCM",
                    "ciphertext": b64encode(ciphertext).decode(),
                },
            }
        ).encode()
        return self.signed(body), body


def keys() -> Keys:
    """临时凭据只存在当前进程，测试不读取商户证书或写入任何密钥文件。"""
    merchant = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    platform = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    private = merchant.private_bytes(
        serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()
    ).decode()
    public = (
        platform.public_key()
        .public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo)
        .decode()
    )
    config = Settings(
        mode="WECHAT",
        values={
            "WX_APP_ID": uuid4().hex,
            "WX_APP_SECRET": secrets.token_urlsafe(32),
            "WX_MERCHANT_ID": uuid4().hex,
            "WX_PRIVATE_KEY": private,
            "WX_PUBLIC_KEY": public,
            "WX_PUBLIC_KEY_ID": "PUB_KEY_ID_" + uuid4().hex,
            "WX_CERT_SERIAL": uuid4().hex,
            "WX_API_V3_KEY": secrets.token_hex(16),
            "WX_NOTIFY_URL": "https://offline.invalid/api/v2/payments/wechat/callback",
        },
    )
    return Keys(merchant, platform, config)


async def test_real_async_sdk_only_on_mock_transport(monkeypatch: pytest.MonkeyPatch) -> None:
    """实际运行支付 SDK 的参数生成、响应验签、回调解密、查询和退款，拒绝任何未知请求。"""
    fixture = await asyncio.to_thread(keys)
    config = fixture.settings
    trade_id = uuid4().hex
    transaction = uuid4().hex
    refund_id = uuid4().hex
    payer = uuid4().hex
    trade = {
        "out_trade_no": trade_id,
        "transaction_id": transaction,
        "mchid": config.values["WX_MERCHANT_ID"],
        "appid": config.values["WX_APP_ID"],
        "trade_state": "SUCCESS",
        "trade_type": "JSAPI",
        "amount": {"currency": "CNY", "total": 920},
        "payer": {"openid": payer},
    }
    refund = {
        "out_refund_no": refund_id,
        "refund_id": uuid4().hex,
        "transaction_id": transaction,
        "amount": {"total": 920, "refund": 920, "currency": "CNY"},
        "status": "SUCCESS",
    }
    calls = []

    async def transport(self: httpx.AsyncHTTPTransport, request: httpx.Request) -> httpx.Response:
        """替换最底层 HTTP 发送，不允许回落到真实套接字。检查 SDK 产生的真实商户请求。"""
        assert request.url.host == "api.mch.weixin.qq.com"
        assert request.headers["authorization"].startswith("WECHATPAY2-SHA256-RSA2048 ")
        assert request.headers["Wechatpay-Serial"] == config.values["WX_PUBLIC_KEY_ID"]
        path = request.url.path
        calls.append(path)
        status = 200
        if path == "/v3/pay/transactions/jsapi":
            submitted = json.loads(request.content)
            assert submitted["out_trade_no"] == trade_id and submitted["payer"] == trade["payer"]
            assert (
                submitted["amount"] == trade["amount"]
                and submitted["notify_url"] == config.values["WX_NOTIFY_URL"]
            )
            body = json.dumps({"prepay_id": trade_id}).encode()
        elif path == f"/v3/pay/transactions/out-trade-no/{trade_id}":
            body = json.dumps(trade).encode()
        elif path == f"/v3/pay/transactions/out-trade-no/{trade_id}/close":
            status = 204
            body = b""
        elif path in ("/v3/refund/domestic/refunds", "/v3/refund/domestic/refunds/" + refund_id):
            if request.method == "POST":
                # 比较 SDK 最终送出的原单总额及本次退回金额，避免两者被混用。
                assert json.loads(request.content)["amount"] == refund["amount"]
            body = json.dumps(refund).encode()
        else:
            raise AssertionError("不允许意外的外部调用或证书下载")
        headers = {"Content-Type": "application/json", **fixture.signed(body)}
        return httpx.Response(status, headers=headers, content=body, request=request)

    monkeypatch.setattr(httpx.AsyncHTTPTransport, "handle_async_request", transport)
    async with open_wechat(config) as channel:
        assert not calls
        prepay = await channel.prepay(trade_id, 920, payer, now() + timedelta(minutes=20))
        args = channel.sign(prepay)
        signed = "\n".join(
            [config.values["WX_APP_ID"], args.time_stamp, args.nonce_str, args.package, ""]
        ).encode()
        fixture.merchant.public_key().verify(
            b64decode(args.pay_sign), signed, padding.PKCS1v15(), hashes.SHA256()
        )
        result = await channel.query(trade_id)
        assert result.transaction == transaction and result.amount == 920 and result.openid == payer
        for query in (False, True):
            assert (await channel.refund(refund_id, transaction, 920, query)).status == "SUCCESS"
        with pytest.raises(ApiError):
            await channel.refund(refund_id, transaction, 921, True)
        refund["amount"] = {"total": 920, "refund": 230, "currency": "CNY"}
        for query in (False, True):
            assert (
                await channel.refund(refund_id, transaction, 230, query, total=920)
            ).status == "SUCCESS"
        with pytest.raises(ApiError):
            await channel.refund(refund_id, transaction, 230, True, total=919)
        await channel.close(trade_id)
        headers, body = fixture.callback(trade)
        assert channel.callback(headers, body) == result
        # 签名不覆盖被改写的报文，过期或陌生公钥也不能作为入账依据。
        for changes, raw in (
            ({}, body + b" "),
            ({"wechatpay-timestamp": "1"}, body),
            ({"wechatpay-serial": "other"}, body),
        ):
            with pytest.raises(ApiError):
                channel.callback({**headers, **changes}, raw)
        invalid: Json
        for invalid in (
            {"appid": uuid4().hex},
            {"mchid": uuid4().hex},
            {"amount": {"total": 920, "currency": "USD"}},
            {"payer": {}},
            {"trade_type": "NATIVE"},
            {"trade_state": "NOTPAY"},
        ):
            with pytest.raises(ApiError):
                channel.callback(*fixture.callback({**trade, **invalid}))


async def test_mini_program_exchange_and_partial_shipping() -> None:
    """核对两件分包、首次完整发货次数为 1、顺丰掩码与其他物流最小披露。"""
    identity, app, merchant, reference, transaction = [uuid4().hex for _ in range(5)]
    parcels = [
        Shipment.model_validate({"department": "DAILY", "carrier": "顺丰", "trackingNo": "SF01"}),
        Shipment.model_validate({"department": "OTC", "carrier": "中通快递", "trackingNo": "ZT01"}),
    ]
    uploads: list[Json] = []
    shipping: Json = {
        "finish_shipping": True,
        "finish_shipping_count": 1,
        "delivery_mode": 2,
        "logistics_type": 1,
        "shipping_list": [
            {"tracking_no": "ZT01", "express_company": "ZTO"},
            {"tracking_no": "SF01", "express_company": "SF"},
        ],
    }
    order = {
        "transaction_id": transaction,
        "merchant_trade_no": reference,
        "merchant_id": merchant,
        "openid": identity,
        "order_state": 6,
        "shipping": shipping,
    }

    def handler(request: httpx.Request) -> httpx.Response:
        """离线小程序服务只为已知路径提供固定样例，禁止未登记的访问。"""
        assert request.url.host == "api.weixin.qq.com"
        path = request.url.path
        if path == "/sns/jscode2session":
            if request.url.params["js_code"] == "expired":
                return httpx.Response(200, json={"errcode": 40029})
            return httpx.Response(200, json={"openid": identity, "session_key": uuid4().hex})
        if path == "/cgi-bin/stable_token":
            return httpx.Response(200, json={"access_token": uuid4().hex})
        if path.endswith("/upload_shipping_info"):
            uploads.append(json.loads(request.content))
            return httpx.Response(200, json={"errcode": 0})
        if path.endswith("/get_order"):
            return httpx.Response(200, json={"errcode": 0, "order": order})
        raise AssertionError("未登记的小程序接口")

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        program = MiniProgram(client, app, uuid4().hex, merchant)
        assert await program.exchange("valid") == identity
        with pytest.raises(ApiError) as error:
            await program.exchange("expired")
        assert error.value.status == 401
        await program.shipping(transaction, identity, parcels, now(), "1234")
        body = uploads[0]
        assert body["delivery_mode"] == 2 and body["is_all_delivered"]
        first, second = body["shipping_list"]
        assert first["contact"] == {"receiver_contact": "****1234"} and "contact" not in second
        delivery = await program.delivery(transaction, identity, reference, parcels)
        assert delivery.matched and delivery.state == 6
        shipping["finish_shipping"] = False
        assert not (await program.delivery(transaction, identity, reference, parcels)).matched
        shipping["finish_shipping"] = True
        shipping["shipping_list"].pop()
        assert not (await program.delivery(transaction, identity, reference, parcels)).matched
        with pytest.raises(ApiError):
            await program.delivery(transaction, identity, uuid4().hex, parcels)


async def test_mini_program_rejects_incomplete_replies() -> None:
    """异常响应不得误认有效登录、发货成功或已签收；物流单包不携带分包专属字段。"""
    identity, reference, transaction, merchant = [uuid4().hex for _ in range(4)]
    shipment = Shipment.model_validate(
        {"department": "DAILY", "carrier": "顺丰速运", "trackingNo": "SF01"}
    )
    token: Json = {"access_token": uuid4().hex}
    replies: list[httpx.Response] = []

    def handler(request: httpx.Request) -> httpx.Response:
        """只消费当前断言指定的下一条离线响应，防止多余调用被忽略。"""
        if request.url.path.endswith("/upload_shipping_info"):
            sent = json.loads(request.content)
            assert sent["delivery_mode"] == 1 and "is_all_delivered" not in sent
        return replies.pop(0)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        program = MiniProgram(client, uuid4().hex, uuid4().hex, merchant)
        for error in (
            httpx.Response(503),
            httpx.Response(200, text="invalid"),
            httpx.Response(200, json=[]),
            httpx.Response(200, json={"errcode": 45011}),
            httpx.Response(200, json={"openid": identity}),
        ):
            replies.append(error)
            with pytest.raises(ApiError) as result:
                await program.exchange("code")
            assert result.value.status == 502
        with pytest.raises(ApiError):
            await program.shipping(transaction, identity, [shipment], now(), "xx00")
        replies.append(httpx.Response(200, json={}))
        with pytest.raises(ApiError):
            await program.shipping(transaction, identity, [shipment], now(), "0000")
        replies.extend([httpx.Response(200, json=token), httpx.Response(200, json={})])
        with pytest.raises(ApiError):
            await program.shipping(transaction, identity, [shipment], now(), "0000")
        order = {
            "transaction_id": transaction,
            "merchant_trade_no": reference,
            "merchant_id": merchant,
            "openid": identity,
            "order_state": 3,
        }
        invalid: Json
        for invalid in (
            {"transaction_id": "other"},
            {"order_state": True},
            {"order_state": 7},
            {"shipping": []},
            {"shipping": {"shipping_list": {}}},
            {"shipping": {"shipping_list": [{"tracking_no": "missing"}]}},
        ):
            replies.extend(
                [
                    httpx.Response(200, json=token),
                    httpx.Response(200, json={"errcode": 0, "order": {**order, **invalid}}),
                ]
            )
            with pytest.raises(ApiError):
                await program.delivery(transaction, identity, reference, [shipment])
        assert not replies


async def test_wechat_unknown_results_and_restrictions(monkeypatch: pytest.MonkeyPatch) -> None:
    """真实 SDK 走离线传输，确认未查到、处理中、异常响应各自的含义，错误不得变成已核实成功。"""
    fixture = await asyncio.to_thread(keys)
    config = fixture.settings
    reference, transaction = uuid4().hex, uuid4().hex
    metadata = {
        "out_trade_no": reference,
        "appid": config.values["WX_APP_ID"],
        "mchid": config.values["WX_MERCHANT_ID"],
    }
    refund = {
        "out_refund_no": reference,
        "refund_id": uuid4().hex,
        "transaction_id": transaction,
        "amount": {"total": 120, "refund": 120, "currency": "CNY"},
    }
    status = 200
    body: object = {}
    signed = True

    async def transport(self: httpx.AsyncHTTPTransport, request: httpx.Request) -> httpx.Response:
        """保留 SDK 原始解析、验签和事件钩子，仅在请求发出前注入测试响应。"""
        raw = json.dumps(body).encode()
        headers = fixture.signed(raw) if signed else {}
        return httpx.Response(
            status,
            headers={"Content-Type": "application/json", **headers},
            content=raw,
            request=request,
        )

    monkeypatch.setattr(httpx.AsyncHTTPTransport, "handle_async_request", transport)
    for invalid in ({"WX_PUBLIC_KEY_ID": "invalid"}, {"WX_NOTIFY_URL": "http://offline.invalid"}):
        with pytest.raises(RuntimeError):
            async with open_wechat(replace(config, values={**config.values, **invalid})):
                pytest.fail("错误配置不得打开收单通道")
    with pytest.raises(ApiError):
        await _restrict_request(
            httpx.Request("GET", "https://api.mch.weixin.qq.com/v3/certificates")
        )
    async with open_wechat(config) as channel:
        body = {"missing": "prepay_id"}
        with pytest.raises(ApiError):
            await channel.prepay(reference, 120, uuid4().hex, now() + timedelta(minutes=1))
        for state, expected in (
            ("CLOSED", "CLOSED"),
            ("NOTPAY", "NOTPAY"),
            ("USERPAYING", "PENDING"),
        ):
            body = {**metadata, "trade_state": state}
            assert (await channel.query(reference)).status == expected
        invalid_reply: object
        for invalid_reply in ([], {}, {"out_trade_no": "other"}):
            body = invalid_reply
            with pytest.raises(ApiError):
                await channel.query(reference)
        signed = False
        with pytest.raises(ApiError):
            await channel.query(reference)
        signed = True
        status = 404
        body = {"code": "ORDER_NOT_EXIST"}
        assert (await channel.query(reference)).status == "ABSENT"
        body = {"code": "RESOURCE_NOT_EXISTS"}
        assert (await channel.refund(reference, transaction, 120, True)).status == "ABSENT"
        status = 200
        body = {**refund, "status": "PROCESSING"}
        assert (await channel.refund(reference, transaction, 120, True)).status == "PENDING"
        body = {**refund, "status": "ABNORMAL"}
        with pytest.raises(ApiError):
            await channel.refund(reference, transaction, 120, True)
        # 即使通知签名有效，资源无法按 SDK 解码也不能被接纳。
        invalid_body = b"not-json"
        with pytest.raises(ApiError):
            channel.callback(fixture.signed(invalid_body), invalid_body)
