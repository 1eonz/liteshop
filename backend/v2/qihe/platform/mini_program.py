"""小程序身份交换与发货管理接口，固定使用微信官方主机，不共享微信支付 SDK 的凭据。"""

import re
from datetime import datetime
from typing import Any

from httpx import AsyncClient, HTTPError

from qihe.core.errors import unauthorized, upstream
from qihe.core.logistics import carrier_code, package_key
from qihe.platform.channel import Delivery
from qihe.schemas.orders import Shipment

# 小程序码按固定正方形尺寸请求。限制响应上限，防止错误页或异常图片占用大量内存。
TRIAL_SIDE = 430
TRIAL_MAX_BYTES = 512 * 1024


class MiniProgram:
    """按配置提供微信登录和物流查询，无本机成功回退分支。"""

    def __init__(self, client: AsyncClient, app_id: str, secret: str, merchant: str) -> None:
        """HTTP 客户端只与本服务共用生命周期，禁止日志输出含 code 的 URL。"""
        self.client = client
        self.app_id = app_id
        self._secret = secret
        self.merchant = merchant

    async def _request(
        self, path: str, params: dict[str, str], data: dict[str, object] | None = None
    ) -> dict[str, Any]:
        """固定域名，不接受外部 URL，所有上游异常收敛成无敏感内容的统一错误。"""
        try:
            response = await self.client.request(
                "POST" if data else "GET",
                "https://api.weixin.qq.com" + path,
                params=params,
                json=data,
            )
            response.raise_for_status()
            result = response.json()
        except (HTTPError, ValueError):
            raise upstream() from None
        if not isinstance(result, dict):
            raise upstream()
        if result.get("errcode", 0) != 0:
            if path == "/sns/jscode2session" and result.get("errcode") in (40029, 40163):
                raise unauthorized()
            raise upstream()
        return result

    async def exchange(self, code: str) -> str:
        """只取当前小程序的 openid，session_key 和 unionid 不进入日志、接口或数据库。"""
        result = await self._request(
            "/sns/jscode2session",
            {
                "appid": self.app_id,
                "secret": self._secret,
                "js_code": code,
                "grant_type": "authorization_code",
            },
        )
        identity = result.get("openid")
        session_key = result.get("session_key")
        if (
            not isinstance(identity, str)
            or not identity.strip()
            or not isinstance(session_key, str)
            or not session_key.strip()
        ):
            raise upstream()
        return identity

    async def _token(self) -> str:
        """每次使用微信稳定令牌接口获取应用凭证，不向业务层或客户端暴露令牌。"""
        response = await self._request(
            "/cgi-bin/stable_token",
            {},
            {
                "grant_type": "client_credential",
                "appid": self.app_id,
                "secret": self._secret,
                "force_refresh": False,
            },
        )
        token = response.get("access_token")
        if not isinstance(token, str) or not token.strip():
            raise upstream()
        return token

    async def trial_code(self, scene: str) -> bytes:
        """只允许固定体验版页面和短时场景码，拒绝非 JPEG、错误信封、重定向及超限数据。"""
        if not re.fullmatch(r"[a-f0-9]{32}", scene):
            raise upstream()
        token = await self._token()
        payload = {
            "scene": scene,
            "page": "service/preview/index",
            "env_version": "trial",
            # 体验版页面可能尚未随正式版发布，页面路径由本适配器固定。
            "check_path": False,
            "width": TRIAL_SIDE,
        }
        try:
            async with self.client.stream(
                "POST",
                "https://api.weixin.qq.com/wxa/getwxacodeunlimit",
                params={"access_token": token},
                json=payload,
                follow_redirects=False,
            ) as response:
                mime = response.headers.get("content-type", "").split(";", 1)[0].strip().lower()
                if response.status_code != 200 or mime != "image/jpeg":
                    raise upstream()
                buffer = bytearray()
                async for part in response.aiter_bytes():
                    if len(buffer) + len(part) > TRIAL_MAX_BYTES:
                        raise upstream()
                    buffer.extend(part)
                return bytes(buffer)
        except HTTPError:
            # 不回传带访问令牌的异常 URL 或上游原文。
            raise upstream() from None

    async def _post(self, operation: str, payload: dict[str, object]) -> dict[str, Any]:
        """发货管理接口封装微信的 JSON 错误码，图片接口不经过此分支。"""
        token = await self._token()
        result = await self._request(
            f"/wxa/sec/order/{operation}", {"access_token": token}, payload
        )
        if result.get("errcode") != 0:
            raise upstream()
        return result

    async def shipping(
        self,
        transaction: str,
        openid: str,
        shipments: list[Shipment],
        uploaded_at: datetime,
        phone_tail: str,
    ) -> None:
        """对原支付流水按单包或分包上报；不在外部描述中暴露购买内容。"""
        packages: list[dict[str, object]] = []
        for shipment in shipments:
            carrier = carrier_code(shipment.carrier)
            package: dict[str, object] = {
                "tracking_no": shipment.tracking_no,
                "express_company": carrier,
                "item_desc": "订单商品",
            }
            # 顺丰强制校验联系方式，原始收件电话不离开订单服务，其他快递完全省略该字段。
            if carrier == "SF":
                if len(phone_tail) != 4 or not phone_tail.isdecimal():
                    raise upstream()
                package["contact"] = {"receiver_contact": "****" + phone_tail}
            packages.append(package)
        payload: dict[str, object] = {
            "order_key": {"order_number_type": 2, "transaction_id": transaction},
            "logistics_type": 1,
            "delivery_mode": 2 if len(packages) > 1 else 1,
            "shipping_list": packages,
            "upload_time": uploaded_at.isoformat(timespec="milliseconds"),
            "payer": {"openid": openid},
        }
        if len(packages) > 1:
            payload["is_all_delivered"] = True
        await self._post("upload_shipping_info", payload)

    async def delivery(
        self, transaction: str, openid: str, reference: str, shipments: list[Shipment]
    ) -> Delivery:
        """微信状态 3、4 才表示收货或完成，校验原买家与商户后才返回。"""
        result = await self._post("get_order", {"transaction_id": transaction})
        order = result.get("order")
        if not isinstance(order, dict) or order.get("transaction_id") != transaction:
            raise upstream()
        if (
            order.get("openid") != openid
            or order.get("merchant_id") != self.merchant
            or order.get("merchant_trade_no") != reference
        ):
            raise upstream()
        state = order.get("order_state")
        if type(state) is not int or state not in (1, 2, 3, 4, 5, 6):
            raise upstream()
        # 允许平台尚未登记发货时省略此对象，异常类型不能当成空记录触发再次上报。
        shipping = order.get("shipping", {})
        if not isinstance(shipping, dict):
            raise upstream()
        records = shipping.get("shipping_list", [])
        if not isinstance(records, list):
            raise upstream()
        # 同时比对实际包裹数、运输方式、公司和单号，状态 6 仅表示资金待结算。
        expected = sorted(package_key(s.carrier, s.tracking_no) for s in shipments)
        actual = []
        for item in records:
            if (
                not isinstance(item, dict)
                or not isinstance(item.get("tracking_no"), str)
                or not isinstance(item.get("express_company"), str)
            ):
                raise upstream()
            actual.append(package_key(item["express_company"], item["tracking_no"]))
        # finish_shipping_count 是历次完整发货的次数，一次发两个包裹仍然只记 1 次。
        count = shipping.get("finish_shipping_count", 1)
        matched = (
            shipping.get("finish_shipping") is True
            and shipping.get("logistics_type") == 1
            and shipping.get("delivery_mode") == (2 if len(expected) > 1 else 1)
            and type(count) is int
            and count > 0
            and sorted(actual) == expected
        )
        return Delivery(state, matched, bool(records) or bool(shipping.get("finish_shipping")))
