"""原路退款的渠道窗口、凭据归属和异常到账。限测试库与离线渠道，不触发真实交易。"""

import asyncio
from dataclasses import replace
from uuid import uuid4

import pytest
from sqlalchemy import select, update

from qihe.core.config import Settings
from qihe.core.errors import ApiError
from qihe.models.funds import LateRefund, Payment, Refund, Ticket
from qihe.models.orders import Order
from qihe.repositories import funds
from qihe.services import order_views, refunds
from qihe.services.context import Runtime, unit
from qihe.services.jobs import sweep
from tests.client import Api
from tests.offline import OfflineChannel, notify, offline_app
from tests.test_journey import _batches
from tests.test_order_channel import REPLY


async def refund_order(api: Api, buyer: Api, sku: str) -> tuple[str, str]:
    """通过下单和通知真实建立待处理退款工单，返回订单主键与运营请求路径。"""
    order = await buyer.order(sku)
    path = "/orders/" + order["id"]
    await buyer.post(path + "/payments")
    await notify(api)
    ticket = await buyer.post(
        path + "/tickets", {"kind": "REFUND", "skuId": sku, "description": "退款核对"}
    )
    return order["id"], "/admin/tickets/" + ticket["id"]


async def test_refund_waits_for_reconciliation(settings: Settings) -> None:
    """渠道处理中保留锁定和原退款号；买家查单确认后再重复核实也不得二次释放。"""
    channel = OfflineChannel()
    async with offline_app(settings, channel) as (api, runtime):
        buyer = await api.buyer(mode="WECHAT")
        admin = await api.admin()
        sku = await buyer.sku()
        order_id, ticket = await refund_order(api, buyer, sku)
        path = "/orders/" + order_id
        channel.refund_pending = True
        result = await admin.request("PUT", ticket, REPLY)
        assert result["status"] == "OPEN"
        assert (await buyer.get(path))["paymentStatus"] == "REFUNDING"
        assert await _batches(admin, sku) == [(1, 1), (39, 0)]
        await admin.request("PUT", ticket, REPLY, status=409)
        channel.refund_pending = False
        key = str(uuid4())
        for _ in range(2):
            history = await buyer.post(path + "/payment-checks", rid=key)
            assert history["paymentStatus"] == "REFUNDED" and history["status"] == "CANCELLED"
        async with unit(runtime, "qihe", uuid4()) as work:
            order = await order_views.load(work, order_id, buyer=False)
            payment = await funds.payment(work.db, order_id)
            assert payment
            await refunds.verify(work, order, payment)
        assert channel.refund_checks == 1 and len(channel.refund_submissions) == 1
        assert await _batches(admin, sku) == [(1, 0), (39, 0)]


async def test_additional_charge_while_refunding(settings: Settings) -> None:
    """退款提交到渠道后出现第二笔异常到账。重新取锁后须阻止自动核销并保留工单及分配。"""
    channel = OfflineChannel()
    async with offline_app(settings, channel) as (api, runtime):
        buyer = await api.buyer(mode="WECHAT")
        admin = await api.admin()
        sku = await buyer.sku()
        order_id, ticket = await refund_order(api, buyer, sku)
        channel.refund_release.clear()
        submitted = asyncio.create_task(admin.request("PUT", ticket, REPLY, status=409))
        try:
            await asyncio.wait_for(channel.refund_started.wait(), 3)
            assert channel.charge
            channel.charge = replace(channel.charge, transaction=uuid4().hex)
            await notify(api)
        finally:
            channel.refund_release.set()
        await submitted
        await sweep(runtime)
        history = await buyer.get("/orders/" + order_id)
        assert history["paymentStatus"] == "REFUNDING" and history["tickets"][0]["status"] == "OPEN"
        assert "异常" in history["holdReason"]
        assert channel.refund_checks == 0 and len(channel.refund_submissions) == 1
        assert await _batches(admin, sku) == [(1, 1), (39, 0)]


async def test_reconcile_after_transaction_change(settings: Settings) -> None:
    """渠道返回时流水已被人工更正，旧流水的成功响应不能覆盖新资料。"""
    channel = OfflineChannel()
    async with offline_app(settings, channel) as (api, runtime):
        buyer = await api.buyer(mode="WECHAT")
        admin = await api.admin()
        sku = await buyer.sku()
        order_id, ticket = await refund_order(api, buyer, sku)
        channel.refund_release.clear()
        submitted = asyncio.create_task(admin.request("PUT", ticket, REPLY, status=409))
        try:
            await asyncio.wait_for(channel.refund_started.wait(), 3)
            async with runtime.sessions.begin() as db:
                await db.execute(
                    update(Payment)
                    .where(Payment.order_id == order_id)
                    .values(transaction_id=uuid4().hex)
                )
        finally:
            channel.refund_release.set()
        result = await submitted
        assert "资料变化" in result["message"]
        assert await _batches(admin, sku) == [(1, 1), (39, 0)]
        async with runtime.sessions() as db:
            assert await db.scalar(select(Refund.verified)) is False


async def test_refund_inconsistent_records(api: Api, runtime: Runtime) -> None:
    """模拟历史记录缺失、错配、旧工单已关闭和重复意图。每种故障均在独立事务中回滚。"""
    buyer = await api.buyer()
    admin = await api.admin()
    sku = await buyer.sku()
    order_id = (await buyer.order(sku))["id"]
    await buyer.pay(order_id)
    ticket = await buyer.post(
        "/orders/" + order_id + "/tickets", {"kind": "REFUND", "skuId": sku, "description": "退款"}
    )
    for issue, expected in (
        ("missing", 404),
        ("channel", 404),
        ("amount", 409),
        ("repeat", 409),
        ("ticket", 404),
        ("status", 409),
        ("late", 409),
    ):
        with pytest.raises(ApiError) as error:
            async with unit(runtime, "qihe", uuid4()) as work:
                order = await order_views.load(work, order_id, buyer=False)
                payment = await funds.payment(work.db, order.id)
                row = await funds.ticket(work.db, order.shop, ticket["id"])
                assert row and payment
                if issue == "late":
                    # 错把正常本机已付订单登记成迟到款，不能让该事件绕过原工单释放库存。
                    payment.status = order.payment_status = "REFUNDING"
                    work.db.add(LateRefund(payment_id=payment.id, amount_cents=order.total_cents))
                elif issue != "missing":
                    await refunds.begin(work, order, row)
                if issue == "channel":
                    payment.transaction_id = None
                elif issue == "amount":
                    await work.db.execute(update(Refund).values(amount_cents=1))
                elif issue == "ticket":
                    await work.db.execute(update(Ticket).values(status="REJECTED"))
                elif issue == "status":
                    await work.db.execute(update(Order).values(status="SHIPPED"))
                elif issue == "repeat":
                    order.payment_status = payment.status = "SUCCESS"
                    await refunds.begin(work, order, row)
                await refunds.verify(work, order, payment)
        assert error.value.status == expected
    assert await _batches(admin, sku) == [(1, 1), (39, 0)]
    assert (await buyer.get("/orders/" + order_id))["paymentStatus"] == "SUCCESS"
