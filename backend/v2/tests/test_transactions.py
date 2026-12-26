"""用真实 PostgreSQL 行锁与不同会话复现竞争，检查回滚、约束和后台超时任务。"""

import asyncio
from datetime import timedelta
from uuid import uuid4

from sqlalchemy import func, select, update

from qihe.models.base import now
from qihe.models.catalog import Batch
from qihe.models.checkout import Quote
from qihe.models.orders import Order
from qihe.services.context import Runtime
from qihe.services.jobs import sweep
from tests.client import ADDRESS, Api
from tests.test_journey import _batches


async def test_concurrent_writes_and_insufficient_cart_rollback(api: Api) -> None:
    """并发相同 ADD 只加一次，不同意图准确累加；下单尾部缺货时回滚报价、分配和购物车。"""
    buyer = await api.buyer()
    admin = await api.admin()
    sku = await buyer.sku()
    cart = "/cart/items/" + sku
    body = {"mode": "ADD", "quantity": 1}
    rid = str(uuid4())
    await asyncio.gather(*(buyer.request("PUT", cart, body, rid=rid) for _ in range(6)))
    assert (await buyer.get("/cart"))["items"][0]["quantity"] == 1
    await buyer.request("PUT", cart, {**body, "quantity": 2}, rid=rid, status=409)
    await asyncio.gather(*(buyer.request("PUT", cart, body) for _ in range(5)))
    assert (await buyer.get("/cart"))["items"][0]["quantity"] == 6
    await buyer.request("PUT", cart, {"mode": "SET", "quantity": 1})
    draft = await buyer.draft([{"skuId": sku, "quantity": 2}], from_cart=True)
    await buyer.post("/orders", draft, status=409)
    assert (await buyer.get("/orders"))["total"] == 0
    assert await _batches(admin, sku) == [(1, 0), (39, 0)]
    await buyer.request("PUT", cart, {"mode": "SET", "quantity": 3})
    intent = str(uuid4())
    results = await asyncio.gather(*(buyer.post("/orders", draft, rid=intent) for _ in range(6)))
    assert len({r["id"] for r in results}) == 1
    assert (await buyer.get("/cart"))["items"][0]["quantity"] == 1
    assert await _batches(admin, sku) == [(1, 1), (39, 1)]
    await buyer.post("/orders", draft, status=409)
    await buyer.post("/orders", {**draft, "fromCart": False}, rid=intent, status=409)


async def test_competing_stock_and_timeout_release(api: Api, runtime: Runtime) -> None:
    """三人同时买 20 件，只有 40 件实物，恰好两单成交。重入超时任务和取消都不能多释放。"""
    admin = await api.admin()
    buyers = await asyncio.gather(*(api.buyer() for _ in range(3)))
    sku = await buyers[0].sku()
    drafts = await asyncio.gather(*(b.draft([{"skuId": sku, "quantity": 20}]) for b in buyers))
    responses = await asyncio.gather(
        *(
            b.client.post("/orders", json=d, headers={**b.headers, "X-Request-Id": str(uuid4())})
            for b, d in zip(buyers, drafts, strict=True)
        )
    )
    assert sorted(r.status_code for r in responses) == [200, 200, 409]
    assert await _batches(admin, sku) == [(1, 1), (39, 39)]
    winners = [
        (b, r.json()["data"]["id"])
        for b, r in zip(buyers, responses, strict=True)
        if r.status_code == 200
    ]
    first, second = winners
    key = str(uuid4())
    for _ in range(2):
        cancel = await first[0].post(f"/orders/{first[1]}/cancellations", rid=key)
        assert cancel["status"] == "CANCELLED" and cancel["paymentStatus"] == "CLOSED"
    assert sum(locked for _, locked in await _batches(admin, sku)) == 20
    await second[0].post(f"/orders/{second[1]}/payments")
    async with runtime.sessions.begin() as db:
        await db.execute(
            update(Order)
            .where(Order.id == second[1])
            .values(expires_at=now() - timedelta(seconds=1))
        )
    await asyncio.gather(sweep(runtime), sweep(runtime))
    assert (await second[0].get("/orders/" + second[1]))["status"] == "CANCELLED"
    assert await _batches(admin, sku) == [(1, 0), (39, 0)]


async def test_quote_fingerprint_consent_and_limit(api: Api, runtime: Runtime) -> None:
    """报价需绑定账户、商品版本和地区，单品限购合并不同规格，客户端确认逐项校验。"""
    buyer = await (await api.buyer()).adult()
    other = await api.buyer()
    admin = await api.admin()
    sku = await buyer.sku("PRIVATE")
    otc = (await admin.get("/admin/products", department="OTC"))["list"][0]
    first, second = otc["skus"]
    item = {"skuId": first["id"], "quantity": 1}
    await buyer.post("/quotes", {"province": "浙江", "items": [item, item]}, status=422)
    await buyer.post("/quotes", {"province": "青海省", "items": [item]}, status=409)
    await buyer.post(
        "/quotes",
        {"province": "浙江", "items": [item, {"skuId": second["id"], "quantity": 2}]},
        status=409,
    )
    draft = await buyer.draft([item, {"skuId": sku, "quantity": 1}])
    for field in ("privateConsent", "otcConsent"):
        await buyer.post("/orders", {**draft, field: False}, status=422)
    await buyer.post("/orders", {**draft, "totalCents": 1}, status=409)
    await buyer.post("/orders", {**draft, "totalCents": True}, status=422)
    await buyer.post("/orders", {**draft, "address": {**ADDRESS, "province": "江苏省"}}, status=409)
    await other.post("/orders", draft, status=409)
    async with runtime.sessions.begin() as db:
        await db.execute(
            update(Quote)
            .where(Quote.id == draft["quoteToken"])
            .values(expires_at=now() - timedelta(minutes=1))
        )
    await buyer.post("/orders", draft, status=409)
    draft = await buyer.draft([item])
    # 即便最终价格一致，商品审核版本发生变化也必须重新确认。
    await admin.request(
        "PUT", "/admin/products/" + otc["id"], {"revision": otc["revision"], "published": True}
    )
    await buyer.post("/orders", draft, status=409)
    async with runtime.sessions() as db:
        assert await db.scalar(select(func.sum(Batch.locked))) == 0


async def test_expired_pending_delayed_charge_and_repeated_shipment(
    api: Api, runtime: Runtime
) -> None:
    """超时任务先认领已到款，再做发货竞争；重复或迟到操作不能二次出库。"""
    buyer = await api.buyer()
    admin = await api.admin()
    sku = await buyer.sku()
    order = await buyer.order(sku, 2)
    ref = "/orders/" + order["id"]
    payment_id = str(uuid4())
    payments = await asyncio.gather(
        *(buyer.post(ref + "/payments", rid=payment_id) for _ in range(3))
    )
    assert len({p["paymentId"] for p in payments}) == 1
    channel = "/local/payments/" + payments[0]["paymentId"] + "/results"
    await buyer.post(channel, {"outcome": "PENDING"})
    await buyer.post(channel, {"outcome": "CANCEL"}, status=409)
    async with runtime.sessions.begin() as db:
        await db.execute(
            update(Order)
            .where(Order.id == order["id"])
            .values(expires_at=now() - timedelta(seconds=1))
        )
    await sweep(runtime)
    assert (await buyer.get(ref))["status"] == "PAID"
    data = {"shipments": [{"department": "DAILY", "carrier": "示例快递", "trackingNo": "12345"}]}
    ship = "/admin" + ref + "/shipments"
    results = await asyncio.gather(
        *(
            admin.client.post(
                ship, headers={**admin.headers, "X-Request-Id": str(uuid4())}, json=data
            )
            for _ in range(3)
        )
    )
    assert sorted(r.status_code for r in results) == [200, 409, 409]
    assert await _batches(admin, sku) == [(0, 0), (38, 0)]
    batch = (await admin.get("/admin/products"))["list"][0]["skus"][0]["batches"][0]
    recall = await admin.post(
        "/admin/batches/" + batch["id"] + "/recalls", {"reason": "发货后召回"}
    )
    assert recall["affectedOrders"] == [order["id"]]
    await buyer.post(ref + "/receipts")
    ticket = await buyer.post(
        ref + "/tickets", {"kind": "SERVICE", "skuId": sku, "description": "服务申请"}
    )
    reply = await admin.request(
        "PUT", "/admin/tickets/" + ticket["id"], {"action": "REJECT", "reply": "已答复"}
    )
    assert reply["status"] == "REJECTED"
