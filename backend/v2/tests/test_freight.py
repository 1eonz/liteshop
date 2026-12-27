"""报价重算、历史金额保护、禁运和批次流水的真实数据库回归。"""

import asyncio
from datetime import timedelta
from uuid import uuid4

from sqlalchemy import update

from qihe.models.catalog import Sku
from qihe.repositories.base import now
from qihe.services.context import Runtime
from tests.client import ADDRESS, Api, Json


def rule(department: str = "DAILY", **values: object) -> Json:
    """合成一个按件阶梯规则，测试按场景覆盖地区和模式。"""
    return {
        "department": department,
        "regions": [],
        "mode": "COUNT",
        "firstUnits": 1,
        "firstCents": 300,
        "stepUnits": 2,
        "stepCents": 50,
        **values,
    }


async def test_freight_and_snapshot(api: Api, runtime: Runtime) -> None:
    """同省多件合计克数向上计费。配置变化使旧报价失效，只禁运收紧会阻断原单。"""
    owner = await api.admin()
    buyer = await api.buyer()
    sku = await buyer.sku()
    path = "/admin/freight"
    origin = await owner.get(path)
    quote: Json = {"province": "浙江", "items": [{"skuId": sku, "quantity": 4}]}
    original = await buyer.draft(quote["items"])
    accepted = await buyer.order(sku)
    base = [rule(), rule("PRIVATE"), rule("OTC")]
    weight = rule(mode="WEIGHT", regions=["浙江"], firstUnits=150, stepUnits=100)
    setup = {"revision": 1, "rules": [*base, weight]}
    for bad in (
        rule(),
        rule(regions=["未知省"]),
        rule(regions=["浙江", "浙江"]),
        rule(firstUnits=0),
        rule(stepCents=-1),
        rule(stepCents=True),
    ):
        await owner.request("PUT", path, {"revision": 1, "rules": [*base, bad]}, status=422)
    await owner.request(
        "PUT", path, {"revision": 1, "rules": [*base, rule("OTC", regions=["青海"])]}, status=409
    )
    assert await owner.get(path) == origin
    rid = str(uuid4())
    a, b = await asyncio.gather(*[owner.request("PUT", path, setup, rid=rid) for _ in range(2)])
    assert a == b and a["revision"] == 2
    await owner.request("PUT", path, setup, status=409)
    await buyer.post("/orders", original, status=409)
    assert (await buyer.post("/quotes", quote))["freightCents"] == 450
    assert (await buyer.post("/quotes", {**quote, "province": "上海市"}))["freightCents"] == 400
    async with runtime.sessions.begin() as db:
        await db.execute(update(Sku).where(Sku.id == sku).values(weight_grams=None))
    await buyer.post("/quotes", quote, status=409)
    before = await buyer.get("/orders/" + accepted["id"])
    assert before["canPay"] and before["freightCents"] == 600
    paid = await buyer.pay(accepted["id"])
    assert paid["totalCents"] == accepted["totalCents"]
    await owner.request(
        "PUT", path, {"revision": 2, "rules": [*base, rule(mode="BLOCK", regions=["浙江"])]}
    )
    admin_path = "/admin/orders/" + accepted["id"]
    blocked = await owner.get(admin_path)
    assert not blocked["canShip"] and blocked["deliveryAddress"] is None
    await owner.post(
        admin_path + "/shipments",
        {"shipments": [{"department": "DAILY", "carrier": "顺丰", "trackingNo": "TEST"}]},
        status=409,
    )
    await buyer.post("/quotes", quote, status=409)
    await buyer.post(
        "/orders/" + accepted["id"] + "/tickets",
        {"skuId": sku, "kind": "REFUND", "description": "申请原路退"},
    )
    await owner.request(
        "PUT",
        path,
        {
            "revision": 3,
            "rules": [
                *base,
                rule(
                    mode="WEIGHT", firstUnits=1, stepUnits=1, stepCents=10000000, regions=["浙江"]
                ),
            ],
        },
    )
    async with runtime.sessions.begin() as db:
        await db.execute(update(Sku).where(Sku.id == sku).values(weight_grams=500))
    await buyer.post("/quotes", quote, status=409)


async def test_inventory_and_adjustment(api: Api) -> None:
    """调整单价、修改同省地址和撤单分别核验原版本、存储密文与库存流水。"""
    buyer = await api.buyer()
    owner = await api.admin()
    sku = await buyer.sku()
    stock = "/admin/inventory-entries"
    incoming = {
        "lotNo": "B-100",
        "quantity": 11,
        "expiresOn": (now().date() + timedelta(days=90)).isoformat(),
    }
    rid = str(uuid4())
    for _ in range(2):
        new = await owner.post("/admin/skus/" + sku + "/batches", incoming, rid=rid)
    lot = next(
        batch
        for s in new["skus"]
        if s["id"] == sku
        for batch in s["batches"]
        if batch["lotNo"] == "B-100"
    )
    assert (await owner.get(stock, skuId=sku))["total"] == 1
    order = await buyer.order(sku, 2)
    reference = order["id"]
    path = "/admin/orders/" + reference + "/changes"
    change = {
        "action": "PRICE",
        "priceCents": 1000,
        "reason": "合成依据",
        "revision": 1,
        "skuId": sku,
    }
    await owner.post(path, {**change, "priceCents": 2200}, status=422)
    await owner.post(path, {**change, "address": ADDRESS}, status=422)
    await owner.post(path, {**change, "skuId": uuid4().hex}, status=404)
    rid = str(uuid4())
    for _ in range(2):
        result = await owner.post(path, change, rid=rid)
        assert (
            result["subtotalCents"] == 2000
            and result["totalCents"] == 2600
            and result["revision"] == 2
        )
    await owner.post(path, change, status=409)
    edit = {
        "action": "ADDRESS",
        "revision": 2,
        "reason": "核对地址",
        "address": {**ADDRESS, "detail": "合成新地址"},
    }
    await owner.post(path, {**edit, "address": {**ADDRESS, "province": "上海"}}, status=409)
    updated = await owner.post(path, edit)
    assert updated["revision"] == 3
    memo = {"action": "NOTE", "reason": "后台保留", "revision": 3}
    assert (await owner.post(path, memo))["internalNote"] == memo["reason"]
    assert "internalNote" not in await buyer.get("/orders/" + reference)
    cancelled = await owner.post(path, {"action": "CANCEL", "reason": "本人要求", "revision": 4})
    assert cancelled["status"] == "CANCELLED"
    logs = await owner.get("/admin/audit-logs")
    assert all(
        value not in str(logs)
        for value in ("合成新地址", "核对地址", "合成依据", "后台保留", ADDRESS["phone"])
    )
    await owner.post("/admin/batches/" + lot["id"] + "/recalls", {"reason": "仅测试"})
    journals = await owner.get(stock, skuId=sku)
    assert [row["kind"] for row in journals["list"]] == ["RECALL", "RELEASE", "RESERVE", "RECEIVE"]
    assert [(row["physical"], row["locked"]) for row in journals["list"]] == [
        (11, 0),
        (11, 0),
        (11, 2),
        (11, 0),
    ]
    assert (await owner.get(stock, orderId=reference, size=1, page=2))["total"] == 2
    assert (await (await api.admin("songyu")).get(stock, orderId=reference))["total"] == 0


async def test_attempt_blocks_adjustment(api: Api) -> None:
    """收银台调起后原单不能改价，即使模拟支付取消也保留原金额。"""
    buyer = await api.buyer()
    owner = await api.admin()
    sku = await buyer.sku()
    order = await buyer.order(sku)
    path = "/admin/orders/" + order["id"] + "/changes"
    action = {"action": "PRICE", "priceCents": 1000, "skuId": sku, "revision": 1, "reason": "测试"}
    await buyer.pay(order["id"], "CANCEL")
    await owner.post(path, action, status=409)
    updated = await owner.post(
        path,
        {
            "action": "ADDRESS",
            "revision": 1,
            "reason": "确认",
            "address": {**ADDRESS, "detail": "同省地址"},
        },
    )
    paid = await buyer.pay(order["id"])
    assert paid["totalCents"] == updated["totalCents"] == order["totalCents"]
    assert (await owner.get("/admin/orders/" + order["id"]))["deliveryAddress"][
        "detail"
    ] == "同省地址"
