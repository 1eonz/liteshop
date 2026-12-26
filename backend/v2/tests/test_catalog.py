"""经营范围、重新发布和对已收款订单的复核。"""

from datetime import timedelta
from uuid import uuid4

from sqlalchemy import update

from qihe.models.base import now
from qihe.models.identity import Store
from qihe.services.context import Runtime
from tests.client import Api, Json


async def change(admin: Api, private: bool, otc: bool, duty: bool = True) -> Json:
    """先读取当前版本，模拟运营员正常提交。"""
    settings = await admin.get("/admin/settings")
    return await admin.request(
        "PUT",
        "/admin/settings",
        {
            "privateEnabled": private,
            "otcEnabled": otc,
            "pharmacistOnDuty": duty,
            "revision": settings["revision"],
        },
    )


async def test_independent_switches_and_expired_evidence(api: Api, runtime: Runtime) -> None:
    """两类范围四种组合均独立，具备声明也不能突破店铺核定上限。"""
    admin = await api.admin()
    buyer = await api.buyer()
    stale = await buyer.adult()
    for private, otc in ((False, False), (False, True), (True, False), (True, True)):
        await change(admin, private, otc)
        active = await buyer.adult() if private else buyer
        assert (await active.get("/products", department="DAILY"))["total"] == 4
        assert (await active.get("/products", department="PRIVATE"))["total"] == (
            2 if private else 0
        )
        assert (await active.get("/products", department="OTC"))["total"] == (3 if otc else 0)
        assert (await active.get("/products", size=1, page=50))["list"] == []
        assert (await api.with_headers(**{"X-Shop-Code": "songyu"}).get("/products"))["total"] == 4
    assert (await stale.get("/products", department="PRIVATE"))["total"] == 0
    await change(admin, True, True, False)
    visible = await buyer.get("/products", department="OTC")
    assert visible["total"] == 3 and not visible["list"][0]["available"]
    sku = await buyer.sku("OTC")
    await buyer.request("PUT", "/cart/items/" + sku, {"mode": "ADD", "quantity": 1}, status=409)
    async with runtime.sessions.begin() as session:
        await session.execute(
            update(Store)
            .where(Store.code == "qihe")
            .values(licensed_until=now() - timedelta(minutes=1))
        )
    assert (await buyer.get("/products"))["total"] == 4
    settings = await admin.get("/admin/settings")
    assert not settings["privateAllowed"] and not settings["otcAllowed"]
    await admin.request(
        "PUT",
        "/admin/settings",
        {
            "privateEnabled": True,
            "otcEnabled": True,
            "pharmacistOnDuty": True,
            "revision": settings["revision"],
        },
        status=403,
    )


async def test_stock_publication_and_batch_recall(api: Api) -> None:
    """批次唯一、临期拒绝、过期版本拒绝。已付款召回后冻结履约但允许整单原路退。"""
    buyer = await api.buyer()
    admin = await api.admin()
    product = (await admin.get("/admin/products", department="OTC"))["list"][0]
    path = "/admin/products/" + product["id"]
    update_body = {"revision": product["revision"], "published": False}
    closed = await admin.request("PUT", path, update_body)
    await admin.request("PUT", path, update_body, status=409)
    await buyer.get("/products/" + product["id"], status=404)
    await admin.request("PUT", path, {"revision": closed["revision"], "published": True})
    sku_id = product["skus"][0]["id"]
    batch_path = "/admin/skus/" + sku_id + "/batches"
    batch = {
        "lotNo": "TEST-123",
        "quantity": 5,
        "expiresOn": (now().date() + timedelta(days=80)).isoformat(),
    }
    await admin.post(
        batch_path,
        {**batch, "expiresOn": (now().date() + timedelta(days=10)).isoformat()},
        status=409,
    )
    rid = str(uuid4())
    await admin.post(batch_path, batch, rid=rid)
    created = await admin.post(batch_path, batch, rid=rid)
    assert created["skus"][0]["availableStock"] == 45
    await admin.post(batch_path, batch, status=409)
    lot = next(b for b in created["skus"][0]["batches"] if b["lotNo"] == batch["lotNo"])
    order = await buyer.order(sku_id)
    reference = "/orders/" + order["id"]
    attempted = await buyer.post(reference + "/payments")
    # 付款发起后撤回资格，仍需落账，随后继续禁止发货和披露详细地址。
    await change(admin, True, False)
    paid = await buyer.post(
        "/local/payments/" + attempted["paymentId"] + "/results", {"outcome": "SUCCESS"}
    )
    assert paid["paymentStatus"] == "SUCCESS" and paid["holdReason"]
    await change(admin, True, True)
    impact = await admin.post(
        "/admin/batches/" + lot["id"] + "/recalls", {"reason": "演示质量追溯"}
    )
    assert impact["affectedOrders"] == [order["id"]]
    detail = await admin.get("/admin" + reference)
    assert not detail["canShip"] and detail["deliveryAddress"] is None and detail["holdReason"]
    shipments = [{"department": "OTC", "carrier": "测试物流", "trackingNo": "001"}]
    await admin.post("/admin" + reference + "/shipments", {"shipments": shipments}, status=409)
    ticket = await buyer.post(
        reference + "/tickets", {"skuId": sku_id, "kind": "REFUND", "description": "演示退款"}
    )
    target = "/admin/tickets/" + ticket["id"]
    await admin.request("PUT", target, {"action": "RESOLVE", "reply": "已登记"}, status=409)
    refund = {"action": "REFUND", "reply": "原路退"}
    key = str(uuid4())
    for _ in range(2):
        assert (await admin.request("PUT", target, refund, rid=key))["status"] == "RESOLVED"
    result = await buyer.get(reference)
    assert (result["status"], result["paymentStatus"]) == ("CANCELLED", "REFUNDED")
    sku = (await admin.get("/admin/products", department="OTC"))["list"][0]["skus"][0]
    assert sku["availableStock"] == 40
    recalled = next(b for b in sku["batches"] if b["id"] == lot["id"])
    assert recalled["physical"] == 5 and recalled["locked"] == 0 and recalled["recalled"]


async def test_history_after_shutdown(api: Api) -> None:
    """停业仍能查历史和投诉；重新开放后，停业期间的临时声明不能继续使用。"""
    buyer = await (await api.buyer()).adult()
    admin = await api.admin()
    sku = await buyer.sku("PRIVATE")
    order = await buyer.order(sku)
    await buyer.pay(order["id"])
    path = "/orders/" + order["id"]
    await change(admin, False, True)
    assert (await buyer.get(path))["groups"] == []
    await api.post("/age-confirmations", {"confirmed": True}, status=403)
    history = await buyer.adult()
    assert (await history.get(path))["groups"] and (
        await history.get("/products", department="PRIVATE")
    )["total"] == 0
    body = {"kind": "QUALITY", "description": "私密订单投诉", "skuId": sku}
    await history.post(path + "/tickets", body)
    assert (await buyer.get(path))["tickets"][0]["description"] == ""
    await change(admin, True, True)
    assert (await history.get(path))["groups"] == []
