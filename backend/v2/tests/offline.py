"""测试专用微信替身。所有应答都由当前测试指定，不会连接微信、商户或其他网络。"""

import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import replace
from datetime import datetime
from uuid import uuid4

import httpx
from sqlalchemy import update

from qihe.core.config import Settings
from qihe.core.database import database
from qihe.core.errors import forbidden, upstream
from qihe.main import create_app
from qihe.models.identity import Store
from qihe.platform.channel import Delivery, RefundResult, Trade
from qihe.schemas.orders import Shipment, WechatPaymentArgs
from qihe.services.context import Runtime
from tests.client import Api


class OfflineChannel:
    """控制到账、关单、物流和退款时序；协议签名另用真实 SDK 与临时密钥验证。"""

    def __init__(self) -> None:
        """默认未付款，可以用事件固定首笔预支付和物流上报的并发窗口。"""
        self.openid = uuid4().hex
        self.queries = 0
        self.closures = 0
        self.refund_checks = 0
        self.delivery_checks = 0
        self.exchanges = 0
        self.prepayments: list[str] = []
        self.trade: Trade | None = None
        self.charge: Trade | None = None
        self.entered = asyncio.Event()
        self.release = asyncio.Event()
        self.release.set()
        self.refunded: set[str] = set()
        self.refund_submissions: list[str] = []
        self.refund_unknown = False
        self.refund_pending = False
        self.refund_started = asyncio.Event()
        self.refund_release = asyncio.Event()
        self.refund_release.set()
        self.shipping_failure = False
        self.shipments = 0
        self.delivered = Delivery(1, False, False)
        self.prepay_failure = False
        self.close_race = False

    async def trial_code(self, scene: str) -> bytes:
        """默认没有体验码渠道，只有专门注入离线协议的预览测试才能取图。"""
        raise upstream()

    async def exchange(self, code: str) -> str:
        """固定同一个应用内主体；指定失败样例模拟平台不可用。"""
        self.exchanges += 1
        if code == "unavailable":
            raise upstream()
        return self.openid

    async def prepay(self, reference: str, amount: int, openid: str, expires: datetime) -> str:
        """渠道先接单再等待返回，期间测试可注入回调、权限变化或数据库核对。"""
        assert openid == self.openid and expires.tzinfo
        self.prepayments.append(reference)
        self.trade = Trade(reference, "NOTPAY")
        self.charge = Trade(reference, "SUCCESS", uuid4().hex, amount, openid)
        self.entered.set()
        await asyncio.wait_for(self.release.wait(), 6)
        if self.prepay_failure:
            raise upstream()
        return reference

    def sign(self, prepay_id: str) -> WechatPaymentArgs:
        """构造仅供应用测试的非真实拉起参数，不产生可实际支付的签名。"""
        return WechatPaymentArgs(
            time_stamp="1",
            nonce_str=uuid4().hex,
            package="prepay_id=" + prepay_id,
            pay_sign=uuid4().hex,
        )

    async def query(self, reference: str) -> Trade:
        """只返回测试设定的当前尝试，不提供跨单数据。"""
        self.queries += 1
        if self.trade is None or self.trade.reference != reference:
            raise upstream()
        return self.trade

    async def close(self, reference: str) -> None:
        """控制关单与到账同时到达的竞态。"""
        self.closures += 1
        if self.close_race:
            self.trade = self.charge
            raise upstream()
        self.trade = Trade(reference, "CLOSED")

    def callback(self, headers: dict[str, str], body: bytes) -> Trade:
        """回调只接受测试专用报文，原始验签流程在协议测试覆盖。"""
        if body != b"{}" or not self.charge:
            raise forbidden()
        return self.charge

    async def refund(
        self,
        reference: str,
        transaction: str,
        amount: int,
        query: bool,
        *,
        total: int | None = None,
    ) -> RefundResult:
        """首次退款可以模拟渠道成功、响应丢失。再次查询须使用同一编号。"""
        self.refund_checks += int(query)
        if (
            not self.charge
            or self.charge.transaction != transaction
            or self.charge.amount != (amount if total is None else total)
            or not 0 < amount <= self.charge.amount
        ):
            raise forbidden()
        if query and reference not in self.refunded:
            return RefundResult("ABSENT")
        if not query:
            self.refund_submissions.append(reference)
            self.refunded.add(reference)
            # 保持事务外等待窗口，测试可在渠道返回前提交另一笔账务复核。
            self.refund_started.set()
            await asyncio.wait_for(self.refund_release.wait(), 6)
            if self.refund_unknown:
                raise upstream()
        if self.refund_pending:
            return RefundResult("PENDING", reference)
        return RefundResult("SUCCESS", reference)

    async def shipping(
        self,
        transaction: str,
        openid: str,
        shipments: list[Shipment],
        uploaded_at: datetime,
        phone_tail: str,
    ) -> None:
        """模拟首次上报失败和重试，检查调用方只有手机号末四位。"""
        assert phone_tail == "0000" and uploaded_at.tzinfo
        self.shipments += 1
        self.entered.set()
        await asyncio.wait_for(self.release.wait(), 6)
        if self.shipping_failure:
            raise upstream()
        self.delivered = Delivery(2, True, True)

    async def delivery(
        self, transaction: str, openid: str, reference: str, shipments: list[Shipment]
    ) -> Delivery:
        """读取测试设定的微信收货状态。"""
        self.delivery_checks += 1
        assert (
            self.charge
            and self.charge.reference == reference
            and self.charge.transaction == transaction
        )
        return self.delivered


@asynccontextmanager
async def offline_app(
    settings: Settings,
    channel: OfflineChannel,
    *,
    app_id: str | None = None,
    merchant: str | None = None,
) -> AsyncIterator[tuple[Api, Runtime]]:
    """只在专用测试 schema 里切换模拟主体。构造时注入纯内存替身，不实例化真实平台连接。"""
    assert settings.test_schema and settings.mode == "LOCAL"
    engine = database(settings)
    try:
        async with engine.begin() as db:
            await db.execute(update(Store).where(Store.code == "qihe").values(demonstration=False))
    finally:
        await engine.dispose()
    config = replace(
        settings,
        mode="WECHAT",
        values={
            **settings.values,
            "WX_APP_ID": app_id or uuid4().hex,
            "WX_MERCHANT_ID": merchant or uuid4().hex,
        },
    )
    app = create_app(config, channel=channel, background=False)
    async with app.router.lifespan_context(app):
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://127.0.0.1:8110/api/v2"
        ) as client:
            yield Api(client, config), app.state.runtime


async def notify(api: Api, status: int = 200) -> None:
    """仿真平台不携带业务令牌和请求编号，核实 HTTP 回应时点。"""
    response = await api.client.post(
        "/payments/wechat/callback", content=b"{}", headers={"Content-Type": "application/json"}
    )
    assert response.status_code == status
    if status == 200:
        assert response.content == b""
