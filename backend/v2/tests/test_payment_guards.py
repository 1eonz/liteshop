"""支付与核销无法确定结果时保留原单，覆盖回执丢失、异步通知、渠道切换和超时恢复。"""

import asyncio
from dataclasses import replace
from datetime import timedelta
from uuid import uuid4

import pytest
from sqlalchemy import update

from qihe.core.config import Settings
from qihe.core.errors import ApiError, upstream
from qihe.models.base import now
from qihe.models.funds import Payment
from qihe.models.identity import Account, Receipt
from qihe.models.orders import Order
from qihe.platform.channel import Trade
from qihe.repositories import funds
from qihe.schemas.orders import LocalPaymentUpdate
from qihe.services import channel_scope, jobs, order_views, payments, settlement
from qihe.services.context import Runtime, unit
from tests.client import Api
from tests.offline import OfflineChannel, notify, offline_app


async def test_payment_result_replay_and_incomplete_receipt(api: Api, runtime: Runtime) -> None:
    """查询和支付意图重放按原支付号处理；回执引用断裂时不可新建尝试或串单。"""
    buyer = await api.buyer()
    order = await buyer.order(await buyer.sku())
    path = "/orders/" + order["id"]
    rid = str(uuid4())
    for _ in range(2):
        assert (await buyer.post(path + "/payment-checks", rid=rid))["canPay"]
    await buyer.post("/local/payments/unknown/results", {"outcome": "SUCCESS"}, status=404)
    start = str(uuid4())
    payment = await buyer.post(path + "/payments", rid=start)
    simulation = "/local/payments/" + payment["paymentId"] + "/results"
    result_key = str(uuid4())
    for _ in range(2):
        result = await buyer.post(simulation, {"outcome": "SUCCESS"}, rid=result_key)
        assert result["status"] == "PAID"
    assert (await buyer.post(path + "/payments", rid=start))["status"] == "SUCCESS"
    await buyer.post(path + "/payments", status=409)
    # 在专库模拟旧回执指向失效的尝试，重试必须停止，不能重新发起支付。
    async with runtime.sessions.begin() as db:
        await db.execute(
            update(Receipt).where(Receipt.client_request_id == start).values(resource=uuid4().hex)
        )
    await buyer.post(path + "/payments", rid=start, status=404)
    async with unit(runtime, "qihe", uuid4()) as work:
        current = await order_views.load(work, order["id"], buyer=False)
        saved = await funds.payment(work.db, current.id)
        assert saved
        with pytest.raises(ApiError):
            await settlement.payer(work, current)
        with pytest.raises(ApiError):
            await settlement.reconcile(work, current, saved)
        with pytest.raises(ApiError):
            settlement.close_attempt(current, saved)
        with pytest.raises(ApiError):
            await settlement.refresh(work, current, Payment(id=uuid4().hex, order_id=current.id))
        with pytest.raises(ApiError):
            await settlement.advance(work, current, "SHIPPED", "COMPLETED")
    assert (await buyer.get(path))["status"] == "PAID"


async def test_incomplete_channel_and_cancel_guards(api: Api, runtime: Runtime) -> None:
    """旧单缺少发起依据时不能自动解锁，切换模式也不能把已发起的支付改由另一渠道处理。"""
    buyer = await api.buyer()
    order = await buyer.order(await buyer.sku())
    path = "/orders/" + order["id"]
    for values in ({"WX_APP_ID": "", "WX_MERCHANT_ID": "test"}, {"WX_APP_ID": "test"}):
        with pytest.raises(ApiError):
            channel_scope.identity(replace(runtime.config, mode="WECHAT", values=values))
    async with runtime.sessions.begin() as db:
        await db.execute(update(Order).values(payment_status="PENDING"))
    await buyer.post(path + "/cancellations", status=409)
    async with runtime.sessions.begin() as db:
        await db.execute(update(Order).values(payment_status="UNPAID"))
    payment = await buyer.post(path + "/payments")
    async with runtime.sessions.begin() as db:
        await db.execute(update(Order).values(mode="WECHAT"))
    await buyer.post(
        "/local/payments/" + payment["paymentId"] + "/results", {"outcome": "SUCCESS"}, status=404
    )
    assert (await buyer.get(path))["holdReason"] == channel_scope.HOLD_REASON
    await buyer.post(path + "/payment-checks", status=409)


async def test_query_uncertainty_does_not_release_stock(
    settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    """先模拟关单响应未知且复查仍未付，再让成功通知先于过时的未支付结果到达。"""
    channel = OfflineChannel()
    async with offline_app(settings, channel) as (api, _):
        buyer = await api.buyer(mode="WECHAT")
        path = "/orders/" + (await buyer.order(await buyer.sku()))["id"]
        payment = await buyer.post(path + "/payments")
        reference = payment["paymentId"]

        async def close_unconfirmed(payment_id: str) -> None:
            """关单响应丢失，后续查询仍应使用原编号。"""
            assert payment_id == reference
            raise upstream()

        async def wrong_reference(payment_id: str) -> Trade:
            """返回无关订单号，业务层不能将它用于原单状态流转。"""
            return Trade(uuid4().hex, "CLOSED")

        async def stale(payment_id: str) -> Trade:
            """查询等待期间收到已核实的成功通知，后返回的旧查询不得覆盖确认结果。"""
            await notify(api)
            return Trade(payment_id, "NOTPAY")

        monkeypatch.setattr(channel, "close", close_unconfirmed)
        await buyer.post(path + "/cancellations", status=502)
        assert (await buyer.get(path))["status"] == "PENDING_PAYMENT"
        monkeypatch.setattr(channel, "query", wrong_reference)
        await buyer.post(path + "/payment-checks", status=502)
        monkeypatch.setattr(channel, "query", stale)
        result = await buyer.post(path + "/payments")
        assert result["status"] == "SUCCESS" and result["wechat"] is None
        assert len(channel.prepayments) == 1


async def test_unknown_notification_and_reused_transaction(settings: Settings) -> None:
    """未知通知和不同支付号下重复流水不记账；缺失原买家渠道身份时不允许拿当前账号代替。"""
    channel = OfflineChannel()
    async with offline_app(settings, channel) as (api, runtime):
        buyer = await api.buyer(mode="WECHAT")
        sku = await buyer.sku()
        first = await buyer.order(sku)
        await buyer.post("/orders/" + first["id"] + "/payments")
        await notify(api)
        original = channel.charge
        assert original
        second = await buyer.order(sku)
        path = "/orders/" + second["id"]
        await buyer.post(path + "/payments")
        assert channel.charge
        second_charge = channel.charge
        channel.charge = replace(second_charge, reference=uuid4().hex)
        await notify(api, 404)
        channel.charge = replace(second_charge, transaction=original.transaction)
        await notify(api, 403)
        channel.charge = second_charge
        async with runtime.sessions.begin() as db:
            await db.execute(
                update(Account).where(Account.role == "BUYER").values(openid_secret="")
            )
        await notify(api, 403)
        assert (await buyer.get(path))["paymentStatus"] == "PENDING"
        async with unit(runtime, "qihe", uuid4()) as work:
            order = await order_views.load(work, second["id"], buyer=False)
            payment = await funds.payment(work.db, order.id)
            assert payment
            with pytest.raises(ApiError):
                settlement.local_trade(order, payment)
            with pytest.raises(ApiError):
                await payments.simulate(work, payment.id, LocalPaymentUpdate(outcome="SUCCESS"))


async def test_manual_reconcile_and_monitor_failure(
    api: Api, runtime: Runtime, monkeypatch: pytest.MonkeyPatch
) -> None:
    """手工单次核对使用独立连接，任务扫描异常不致后台进程退出；关闭时可立即取消等待。"""
    buyer = await api.buyer()
    order = await buyer.order(await buyer.sku())
    async with runtime.sessions.begin() as db:
        await db.execute(update(Order).values(expires_at=now() - timedelta(minutes=1)))
    await jobs.run_once(runtime.config)
    assert (await buyer.get("/orders/" + order["id"]))["status"] == "CANCELLED"
    # 模拟迁入资料仍有退款标记、却查不到支付尝试。任务不得从商品金额推测退款或改动终态。
    async with runtime.sessions.begin() as db:
        await db.execute(update(Order).values(payment_status="REFUNDING"))
    await jobs.sweep(runtime)
    deferred = await buyer.get("/orders/" + order["id"])
    assert deferred["paymentStatus"] == "REFUNDING" and deferred["status"] == "CANCELLED"
    entered = asyncio.Event()

    async def unavailable(current: Runtime) -> None:
        """仅使本轮扫描异常，用事件确认监控仍在下一次扫描前的等待状态。"""
        assert current is runtime
        entered.set()
        raise OSError("测试扫描暂不可用")

    monkeypatch.setattr(jobs, "sweep", unavailable)
    monitor = asyncio.create_task(jobs.monitor(runtime))
    try:
        await asyncio.wait_for(entered.wait(), 3)
        assert not monitor.done()
    finally:
        monitor.cancel()
        with pytest.raises(asyncio.CancelledError):
            await monitor
