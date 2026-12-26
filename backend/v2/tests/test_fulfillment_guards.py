"""履约、工单与平台补传的状态互斥验证。重试时不重复出库，不让旧响应覆盖已确认结果。"""

import asyncio
from uuid import uuid4

from sqlalchemy import select, update

from qihe.core.config import Settings
from qihe.models.funds import Payment
from qihe.models.identity import Receipt
from qihe.models.orders import Order
from qihe.platform.channel import Delivery
from qihe.services.context import Runtime
from qihe.services.jobs import sweep
from tests.client import Api
from tests.offline import OfflineChannel, notify, offline_app
from tests.test_journey import _batches
from tests.test_order_channel import REPLY, SHIPMENT


async def test_shipment_and_ticket_state_guards(api: Api, runtime: Runtime) -> None:
    """待付款、缺流水、待处理退款都不能发货；拒绝退款后可正常出库，重试不重复签收。"""
    buyer = await api.buyer()
    admin = await api.admin()
    sku = await buyer.sku()
    order = await buyer.order(sku)
    path = "/orders/" + order["id"]
    shipping = "/admin" + path + "/shipments"
    checks = "/admin" + path + "/shipping-checks"
    body = {"shipments": [SHIPMENT]}
    refund = {"kind": "REFUND", "skuId": sku, "description": "暂不需要"}
    await buyer.post(path + "/tickets", refund, status=409)
    await buyer.post(path + "/receipts", status=409)
    await admin.post(checks, status=409)
    await admin.post(shipping, body, status=409)
    payment = await buyer.post(path + "/payments")
    await buyer.post("/local/payments/" + payment["paymentId"] + "/results", {"outcome": "SUCCESS"})
    async with runtime.sessions.begin() as db:
        await db.execute(update(Payment).values(transaction_id=None))
    await admin.post(shipping, body, status=409)
    async with runtime.sessions.begin() as db:
        await db.execute(update(Payment).values(transaction_id="local-" + payment["paymentId"]))
    await buyer.post(path + "/tickets", {**refund, "description": " "}, status=422)
    refund_key = str(uuid4())
    ticket = await buyer.post(path + "/tickets", refund, rid=refund_key)
    # 专库内模拟历史工单回执所指资源缺失，重放只报错，不重新登记或重复冻结。
    async with runtime.sessions.begin() as db:
        await db.execute(
            update(Receipt)
            .where(Receipt.client_request_id == refund_key)
            .values(resource=uuid4().hex)
        )
    await buyer.post(path + "/tickets", refund, rid=refund_key, status=404)
    target = "/admin/tickets/" + ticket["id"]
    await buyer.post(path + "/tickets", refund, status=409)
    await admin.post(shipping, body, status=409)
    assert await _batches(admin, sku) == [(1, 1), (39, 0)]
    await admin.request("PUT", "/admin/tickets/unknown", REPLY, status=404)
    await admin.request("PUT", target, {**REPLY, "reply": " "}, status=422)
    await admin.request("PUT", target, {"action": "REJECT", "reply": "已协商继续发货"})
    await admin.request("PUT", target, REPLY, status=409)
    service = await buyer.post(path + "/tickets", {**refund, "kind": "SERVICE"})
    await admin.request("PUT", "/admin/tickets/" + service["id"], REPLY, status=409)
    await admin.post(shipping, body)
    check_id, receipt_id = str(uuid4()), str(uuid4())
    for _ in range(2):
        await admin.post(checks, rid=check_id)
        assert (await buyer.post(path + "/receipts", rid=receipt_id))["status"] == "COMPLETED"
    assert await _batches(admin, sku) == [(0, 0), (39, 0)]


async def test_no_private_ticket_without_new_confirmation(api: Api) -> None:
    """未携带有效声明时，私密商品的工单重放及新申请均不能访问原内容。"""
    buyer = await api.buyer()
    adult = await buyer.adult()
    sku = await adult.sku("PRIVATE")
    order = await adult.order(sku)
    await adult.pay(order["id"])
    path = "/orders/" + order["id"] + "/tickets"
    body = {"kind": "QUALITY", "skuId": sku, "description": "售后咨询"}
    rid = str(uuid4())
    await adult.post(path, body, rid=rid)
    await buyer.post(path, body, rid=rid, status=403)
    await buyer.post(path, body, status=403)


async def test_retry_only_missing_delivery_and_recheck_history(settings: Settings) -> None:
    """微信已登记部分资料时不重复上报；补偿前检查历史出库记录，缺日期或重复包裹应人工复核。"""
    channel = OfflineChannel()
    async with offline_app(settings, channel) as (api, runtime):
        buyer = await api.buyer(mode="WECHAT")
        admin = await api.admin()
        sku = await buyer.sku()
        path = "/orders/" + (await buyer.order(sku))["id"]
        await buyer.post(path + "/payments")
        await notify(api)
        channel.delivered = Delivery(2, False, True)
        first = await admin.post("/admin" + path + "/shipments", {"shipments": [SHIPMENT]})
        assert first["shippingSync"] == "PENDING" and channel.shipments == 0
        checks = "/admin" + path + "/shipping-checks"
        async with runtime.sessions.begin() as db:
            shipped_at = await db.scalar(select(Order.shipped_at))
            await db.execute(update(Order).values(shipped_at=None))
        await admin.post(checks, status=409)
        async with runtime.sessions.begin() as db:
            await db.execute(
                update(Order).values(shipped_at=shipped_at, shipments=[SHIPMENT, SHIPMENT])
            )
        await admin.post(checks, status=409)
        async with runtime.sessions.begin() as db:
            await db.execute(update(Order).values(shipments=[SHIPMENT]))
        channel.delivered = Delivery(2, True, True)
        await sweep(runtime)
        assert (await buyer.get(path))["shippingSync"] == "SYNCED"
        assert channel.shipments == 0 and channel.delivery_checks == 2
        assert await _batches(admin, sku) == [(0, 0), (39, 0)]


async def test_late_shipping_failure_keeps_confirmed_state(settings: Settings) -> None:
    """提交等待期间已被另一次人工核实，较晚返回的网络失败不得降级为需补传或再次出库。"""
    channel = OfflineChannel()
    async with offline_app(settings, channel) as (api, runtime):
        buyer = await api.buyer(mode="WECHAT")
        admin = await api.admin()
        sku = await buyer.sku()
        path = "/orders/" + (await buyer.order(sku))["id"]
        await buyer.post(path + "/payments")
        await notify(api)
        channel.entered.clear()
        channel.release.clear()
        channel.shipping_failure = True
        shipping = asyncio.create_task(
            admin.post("/admin" + path + "/shipments", {"shipments": [SHIPMENT]})
        )
        try:
            await asyncio.wait_for(channel.entered.wait(), 3)
            async with runtime.sessions.begin() as db:
                await db.execute(update(Order).values(shipping_sync="SYNCED"))
        finally:
            channel.release.set()
        assert (await shipping)["shippingSync"] == "SYNCED"
        assert await _batches(admin, sku) == [(0, 0), (39, 0)]
