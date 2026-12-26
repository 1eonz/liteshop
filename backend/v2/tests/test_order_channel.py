"""核对交易渠道切换和物流包裹。只用专库和离线微信替身，核实原始占用与渠道调用次数。"""

from datetime import timedelta
from uuid import uuid4

from sqlalchemy import select, update

from qihe.core.config import Settings
from qihe.models.orders import Order
from qihe.repositories.base import now
from qihe.services import channel_scope
from qihe.services.jobs import sweep
from tests.client import Api
from tests.offline import OfflineChannel, notify, offline_app
from tests.test_journey import _batches

SHIPMENT = {"department": "DAILY", "carrier": "顺丰", "trackingNo": "SF001"}
REPLY = {"action": "REFUND", "reply": "同意退款"}


async def test_repeated_package_before_stock_change(api: Api) -> None:
    """三组同时发货必须提供三份有效包裹，不能借助空格、别名、大小写复用同一份。"""
    buyer = await (await api.buyer()).adult()
    admin = await api.admin()
    skus = [await buyer.sku(d) for d in ("DAILY", "PRIVATE", "OTC")]
    draft = await buyer.draft([{"skuId": sku, "quantity": 1} for sku in skus])
    order = await buyer.post("/orders", draft)
    await buyer.pay(order["id"])
    path = "/admin/orders/" + order["id"]
    third = {**SHIPMENT, "department": "OTC", "trackingNo": "SF003"}
    before = [await _batches(admin, sku) for sku in skus]
    for name, tracking in (
        ("顺丰", "SF001"),
        ("顺 丰速运", "SF 001"),
        ("sF", " sf0 01 "),
        (" ", "abc"),
        ("顺丰", "　 "),
    ):
        other = {"department": "PRIVATE", "carrier": name, "trackingNo": tracking}
        await admin.post(path + "/shipments", {"shipments": [SHIPMENT, other, third]}, status=422)
        current = await admin.get(path)
        assert current["status"] == "PAID" and current["shipments"] == []
        assert [await _batches(admin, sku) for sku in skus] == before
    # 单号命名空间由物流公司决定，不同公司巧合撞号时允许履约。
    second = {"department": "PRIVATE", "carrier": "中 通", "trackingNo": "SF 001"}
    shipped = await admin.post(path + "/shipments", {"shipments": [SHIPMENT, second, third]})
    assert shipped["shipments"][1] == {**second, "carrier": "中通", "trackingNo": "SF001"}
    assert shipped["status"] == "SHIPPED"
    assert [await _batches(admin, sku) for sku in skus] == [[(0, 0), (39, 0)]] * 3


async def test_switch_identity_before_expiry_and_callback(settings: Settings) -> None:
    """切换 AppID 或商户号都不得接管未付单和在途支付，缺失任一历史字段按同样规则处理。"""
    channel = OfflineChannel()
    app_id, merchant = uuid4().hex, uuid4().hex
    async with offline_app(settings, channel, app_id=app_id, merchant=merchant) as (api, runtime):
        buyer = await api.buyer(mode="WECHAT")
        sku = await buyer.sku()
        order = await buyer.order(sku)
        path = "/orders/" + order["id"]
        await buyer.post(path + "/payments")
        unpaid = await buyer.order(sku)
        async with runtime.sessions.begin() as db:
            persisted = (
                await db.execute(select(Order.wechat_app_id, Order.wechat_merchant_id))
            ).all()
            assert persisted == [(app_id, merchant)] * 2
            await db.execute(
                update(Order)
                .where(Order.id == order["id"])
                .values(expires_at=now() - timedelta(minutes=1))
            )

    for application, seller in ((uuid4().hex, merchant), (app_id, uuid4().hex)):
        async with offline_app(settings, channel, app_id=application, merchant=seller) as (
            api,
            runtime,
        ):
            await sweep(runtime)
            await notify(api, 409)
            admin = await api.admin()
            assert (await admin.get("/admin" + path))["holdReason"] == channel_scope.HOLD_REASON
            assert await _batches(admin, sku) == [(1, 1), (39, 1)]
            if application == app_id:
                buyer = await api.buyer(mode="WECHAT")
                for target in (path, "/orders/" + unpaid["id"]):
                    history = await buyer.get(target)
                    assert not history["canPay"] and not history["canCancel"]
                    for action in ("payments", "payment-checks", "cancellations"):
                        await buyer.post(f"{target}/{action}", status=409)
    async with offline_app(settings, channel, app_id=app_id, merchant=merchant) as (api, runtime):
        buyer = await api.buyer(mode="WECHAT")
        for app, shop in ((None, merchant), (app_id, None), (" ", merchant), (app_id, " ")):
            async with runtime.sessions.begin() as db:
                await db.execute(update(Order).values(wechat_app_id=app, wechat_merchant_id=shop))
            await sweep(runtime)
            await notify(api, 409)
            await buyer.post(path + "/payment-checks", status=409)
        assert channel.queries == channel.closures == 0 and len(channel.prepayments) == 1
        # 恢复已核对过的测试身份后，原单仍按原支付号核实，不需要重新建单。
        async with runtime.sessions.begin() as db:
            await db.execute(
                update(Order).values(wechat_app_id=app_id, wechat_merchant_id=merchant)
            )
        await sweep(runtime)
        assert channel.queries == 2 and channel.closures == 1
        assert (await buyer.get(path))["status"] == "CANCELLED"


async def test_merchant_rotation_blocks_refund_and_delivery(settings: Settings) -> None:
    """切换商户后保留发货、退款中、已付款三种历史；主动操作和补偿任务都不能向新商户发送。"""
    channel = OfflineChannel()
    app_id = uuid4().hex
    async with offline_app(settings, channel, app_id=app_id) as (api, _):
        buyer = await api.buyer(mode="WECHAT")
        admin = await api.admin()
        sku = await buyer.sku()
        refund = {"kind": "REFUND", "skuId": sku, "description": "整单原路退"}
        body = {"shipments": [SHIPMENT]}
        paths = []
        for index in range(4):
            path = "/orders/" + (await buyer.order(sku))["id"]
            paths.append(path)
            await buyer.post(path + "/payments")
            await notify(api)
            if index == 0:
                ticket = await buyer.post(path + "/tickets", refund)
                target = "/admin/tickets/" + ticket["id"]
                rid = str(uuid4())
                channel.refund_unknown = True
                await admin.request("PUT", target, REPLY, rid=rid, status=502)
            if index in (1, 2):
                channel.shipping_failure = index == 1
                await admin.post("/admin" + path + "/shipments", body)
        before = await _batches(admin, sku)
    async with offline_app(settings, channel, app_id=app_id) as (other, runtime):
        buyer = await other.buyer(mode="WECHAT")
        admin = await other.admin()
        refunding, failed, shipped, paid = paths
        await sweep(runtime)
        await admin.request("PUT", target, REPLY, rid=rid, status=409)
        await buyer.post(refunding + "/payment-checks", status=409)
        await admin.post("/admin" + failed + "/shipping-checks", status=409)
        await buyer.post(shipped + "/receipts", status=409)
        await admin.post("/admin" + paid + "/shipments", body, status=409)
        await buyer.post(paid + "/tickets", refund, status=409)
        for path in paths:
            history = await buyer.get(path)
            assert history["holdReason"] == channel_scope.HOLD_REASON
            assert not history["canConfirm"] and not history["merchantTradeNo"]
            detail = await admin.get("/admin" + path)
            assert not detail["canShip"] and detail["deliveryAddress"] is None
        assert await _batches(admin, sku) == before
        assert len(channel.refund_submissions) == 1 and channel.refund_checks == 0
        assert channel.shipments == 2 and channel.delivery_checks == 3
