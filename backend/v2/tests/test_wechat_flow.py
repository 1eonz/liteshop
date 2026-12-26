"""微信应用层离线验证：支付、异常重入、迟到到账、履约与原路退。"""

import asyncio
from dataclasses import replace
from uuid import uuid4

from sqlalchemy import func, select

from qihe.core.config import Settings
from qihe.models.funds import Charge
from qihe.platform.channel import Delivery, Trade
from qihe.services.jobs import sweep
from tests.client import ADDRESS
from tests.offline import OfflineChannel, notify, offline_app
from tests.test_catalog import change
from tests.test_journey import _batches


async def test_app_identity_exchange_and_mode_isolation(settings: Settings) -> None:
    """同一 code 重试不再次交换，换 AppID 不认旧会话或相同 openid 下的旧地址。"""
    channel = OfflineChannel()
    async with offline_app(settings, channel) as (api, _):
        rid = str(uuid4())
        code = uuid4().hex
        first, again = await asyncio.gather(
            *(api.buyer(code, rid=rid, mode="WECHAT") for _ in range(2))
        )
        assert channel.exchanges == 1 and first.headers == again.headers
        await first.post("/addresses", {**ADDRESS, "isDefault": True})
        await api.post("/sessions", {"mode": "LOCAL", "code": uuid4().hex}, status=403)
        await api.post("/sessions", {"mode": "WECHAT", "code": "unavailable"}, status=502)
        await first.post("/local/payments/unknown/results", {"outcome": "SUCCESS"}, status=404)
    async with offline_app(settings, channel) as (other, _):
        await other.with_headers(**first.headers).get("/addresses", status=401)
        separate = await other.buyer(mode="WECHAT")
        assert (await separate.get("/addresses"))["items"] == []


async def test_prepay_outside_locks_and_callback_first(settings: Settings) -> None:
    """渠道阻塞期间回调、管理员和另一个请求仍能进入。重复发起不得再次调 SDK。"""
    channel = OfflineChannel()
    async with offline_app(settings, channel) as (api, runtime):
        buyer = await api.buyer(mode="WECHAT")
        admin = await api.admin()
        order = await buyer.order(await buyer.sku("OTC"))
        path = "/orders/" + order["id"]
        channel.release.clear()
        task = asyncio.create_task(buyer.post(path + "/payments"))
        try:
            await asyncio.wait_for(channel.entered.wait(), 3)
            await asyncio.wait_for(buyer.post(path + "/payments", status=409), 3)
            assert len(channel.prepayments) == 1
            await asyncio.wait_for(change(admin, True, False), 3)
            await asyncio.wait_for(notify(api), 3)
            await notify(api)
        finally:
            channel.release.set()
        result = await task
        assert result["status"] == "SUCCESS" and result["wechat"] is None
        paid = await admin.get("/admin" + path)
        assert (
            paid["paymentStatus"] == "SUCCESS"
            and not paid["canShip"]
            and paid["deliveryAddress"] is None
        )
        async with runtime.sessions() as db:
            assert await db.scalar(select(func.count()).select_from(Charge)) == 1


async def test_revoked_during_prepay_blocks_signature(settings: Settings) -> None:
    """渠道返回前撤回资质，不可签发已不允许购买的微信参数；可按原单关单。"""
    channel = OfflineChannel()
    async with offline_app(settings, channel) as (api, _):
        buyer = await api.buyer(mode="WECHAT")
        admin = await api.admin()
        order = await buyer.order(await buyer.sku("OTC"))
        path = "/orders/" + order["id"]
        channel.release.clear()
        task = asyncio.create_task(buyer.post(path + "/payments", status=409))
        try:
            await asyncio.wait_for(channel.entered.wait(), 3)
            await asyncio.wait_for(change(admin, True, False), 3)
        finally:
            channel.release.set()
        await task
        result = await buyer.post(path + "/cancellations")
        assert result["status"] == "CANCELLED"


async def test_resume_notpay_and_close_race(settings: Settings) -> None:
    """微信未支付只允许手动继续原单。支付中、不确定结果和关单时到账都不得误放库存。"""
    channel = OfflineChannel()
    async with offline_app(settings, channel) as (api, _):
        buyer = await api.buyer(mode="WECHAT")
        order = await buyer.order(await buyer.sku())
        path = "/orders/" + order["id"]
        first = await buyer.post(path + "/payments")
        assert first["wechat"]["package"] == "prepay_id=" + first["paymentId"]
        assert (await buyer.post(path + "/payment-checks"))["canPay"]
        second = await buyer.post(path + "/payments")
        assert first["paymentId"] == second["paymentId"] and len(channel.prepayments) == 1
        channel.trade = Trade(first["paymentId"], "PENDING")
        assert not (await buyer.post(path + "/payment-checks"))["canPay"]
        await buyer.post(path + "/payments", status=409)
        await buyer.post(path + "/cancellations", status=409)
        channel.trade = None
        await buyer.post(path + "/payment-checks", status=502)
        assert (await buyer.get(path))["paymentStatus"] == "PENDING"
        channel.trade = Trade(first["paymentId"], "NOTPAY")
        channel.close_race = True
        paid = await buyer.post(path + "/cancellations")
        assert paid["paymentStatus"] == "SUCCESS" and paid["status"] == "PAID"


async def test_late_charge_refunded_once_without_stock_change(settings: Settings) -> None:
    """原单确认关闭后收到匹配的第一笔收款，退款丢响应须查证，不能再释放已转给新买家的占用。"""
    channel = OfflineChannel()
    async with offline_app(settings, channel) as (api, runtime):
        buyer = await api.buyer(mode="WECHAT")
        admin = await api.admin()
        sku = await buyer.sku()
        order = await buyer.order(sku)
        path = "/orders/" + order["id"]
        await buyer.post(path + "/payments")
        assert (await buyer.post(path + "/cancellations"))["status"] == "CANCELLED"
        await buyer.order(sku)
        saved = channel.charge
        assert saved
        for incorrect in (replace(saved, amount=1), replace(saved, openid=uuid4().hex)):
            channel.charge = incorrect
            await notify(api, 403)
        assert (await buyer.get(path))["paymentStatus"] == "CLOSED"
        channel.charge = saved
        await notify(api)
        await notify(api)
        assert (await buyer.get(path))["paymentStatus"] == "REFUNDING"
        channel.refund_unknown = True
        await sweep(runtime)
        assert (await buyer.get(path))["paymentStatus"] == "REFUNDING"
        await sweep(runtime)
        await notify(api)
        result = await buyer.get(path)
        assert result["status"] == "CANCELLED" and result["paymentStatus"] == "REFUNDED"
        assert len(channel.refund_submissions) == 1 and await _batches(admin, sku) == [
            (1, 1),
            (39, 0),
        ]


async def test_conflicting_old_charge_freezes_order(settings: Settings) -> None:
    """旧尝试关闭并存在新支付时，迟到实收必须单独入账并冻结，不能套用原路退或出库。"""
    channel = OfflineChannel()
    async with offline_app(settings, channel) as (api, runtime):
        buyer = await api.buyer(mode="WECHAT")
        admin = await api.admin()
        order = await buyer.order(await buyer.sku())
        path = "/orders/" + order["id"]
        first = await buyer.post(path + "/payments")
        old = channel.charge
        channel.trade = Trade(first["paymentId"], "CLOSED")
        await buyer.post(path + "/payment-checks")
        second = await buyer.post(path + "/payments")
        assert first["paymentId"] != second["paymentId"]
        channel.charge = old
        await notify(api)
        detail = await admin.get("/admin" + path)
        assert detail["holdReason"] and not detail["canShip"] and detail["deliveryAddress"] is None
        await sweep(runtime)
        assert not channel.refund_submissions
        async with runtime.sessions() as db:
            assert await db.scalar(select(Charge.needs_review)) is True


async def test_shipping_retries_and_receipt_mode(settings: Settings) -> None:
    """同步失败单独重试，上传中的互斥和状态 6、部分包裹不能推进收货。"""
    channel = OfflineChannel()
    async with offline_app(settings, channel) as (api, _):
        buyer = await api.buyer(mode="WECHAT")
        admin = await api.admin()
        sku = await buyer.sku()
        order = await buyer.order(sku)
        path = "/orders/" + order["id"]
        payment = await buyer.post(path + "/payments")
        await notify(api)
        channel.shipping_failure = True
        body = {"shipments": [{"department": "DAILY", "carrier": "顺丰", "trackingNo": "示例运单"}]}
        first = await admin.post("/admin" + path + "/shipments", body)
        assert first["shippingSync"] == "FAILED" and first["status"] == "SHIPPED"
        channel.shipping_failure = False
        channel.entered.clear()
        channel.release.clear()
        checks = "/admin" + path + "/shipping-checks"
        retry = asyncio.create_task(admin.post(checks))
        try:
            await asyncio.wait_for(channel.entered.wait(), 3)
            await asyncio.wait_for(admin.post(checks, status=409), 3)
        finally:
            channel.release.set()
        assert (await retry)["shippingSync"] == "SYNCED"
        assert channel.shipments == 2 and await _batches(admin, sku) == [(0, 0), (39, 0)]
        current = await buyer.get(path)
        assert (
            current["receiptMode"] == "WECHAT"
            and current["merchantTradeNo"] == payment["paymentId"]
        )
        for result in (Delivery(6, True, True), Delivery(3, False, True)):
            channel.delivered = result
            await buyer.post(path + "/receipts", status=409)
        channel.delivered = Delivery(3, True, True)
        assert (await buyer.post(path + "/receipts"))["status"] == "COMPLETED"


async def test_wechat_refund_after_unknown_result(settings: Settings) -> None:
    """真实渠道受理退款后丢失响应，重放工单只能查原退款单，不得再次调用退款提交。"""
    channel = OfflineChannel()
    async with offline_app(settings, channel) as (api, _):
        buyer = await api.buyer(mode="WECHAT")
        admin = await api.admin()
        sku = await buyer.sku()
        order = await buyer.order(sku)
        path = "/orders/" + order["id"]
        channel.prepay_failure = True
        key = str(uuid4())
        await buyer.post(path + "/payments", rid=key, status=502)
        channel.prepay_failure = False
        await buyer.post(path + "/payments", rid=key)
        assert len(set(channel.prepayments)) == 1
        await notify(api)
        ticket = await buyer.post(
            path + "/tickets", {"skuId": sku, "kind": "REFUND", "description": "已付款未发货"}
        )
        target = "/admin/tickets/" + ticket["id"]
        reply = {"action": "REFUND", "reply": "同意退款"}
        rid = str(uuid4())
        channel.refund_unknown = True
        await admin.request("PUT", target, reply, rid=rid, status=502)
        assert (await buyer.get(path))["paymentStatus"] == "REFUNDING"
        assert (await admin.request("PUT", target, reply, rid=rid))["status"] == "RESOLVED"
        assert (await buyer.get(path))["paymentStatus"] == "REFUNDED"
        assert len(channel.refund_submissions) == 1 and await _batches(admin, sku) == [
            (1, 0),
            (39, 0),
        ]
