"""跨角色整单退回，核对发货原批次、不重复计入实物以及退款成交状态。"""

import asyncio
from uuid import uuid4

from tests.client import Api, Json
from tests.employees import employee


async def shipment(buyer: Api, warehouse: Api, items: list[Json], departments: list[str]) -> Json:
    """模拟同店原单，使用真实报价、出库和批次清单。"""
    order = await buyer.post("/orders", await buyer.draft(items))
    await buyer.pay(order["id"])
    return await warehouse.post(
        "/admin/orders/" + order["id"] + "/shipments",
        {
            "shipments": [
                {"department": d, "carrier": "顺丰", "trackingNo": "TEST" + str(i)}
                for i, d in enumerate(departments)
            ]
        },
    )


async def test_inspection_before_refund(api: Api) -> None:
    """同一规格拆批且同一批混合封签状态，要求整单验收成功后财务才可退款。"""
    owner = await api.admin()
    warehouse = await employee(api, owner, "WAREHOUSE")
    support = await employee(api, owner, "SUPPORT")
    finance = await employee(api, owner, "FINANCE")
    buyer = await api.buyer()
    sku = await buyer.sku()
    original = await buyer.order(sku, 4)
    ref = original["id"]
    path = "/orders/" + ref
    await buyer.pay(ref)
    for staff in (support, finance):
        preview = await staff.get("/admin" + path)
        assert preview["deliveryAddress"] is None and not preview["canShip"]
    shipped = await warehouse.post(
        "/admin" + path + "/shipments",
        {"shipments": [{"department": "DAILY", "carrier": "顺丰", "trackingNo": "FAKE"}]},
    )
    assert len(shipped["dispatchLots"]) == 2
    await buyer.post(path + "/receipts")
    request = {"skuId": sku, "kind": "REFUND", "description": "退回整单", "returnRequested": True}
    await buyer.post(path + "/tickets", {**request, "kind": "QUALITY"}, status=422)
    ticket = await buyer.post(path + "/tickets", request)
    await buyer.post(path + "/tickets", request, status=409)
    assert ticket["returnRequested"] and ticket["inspection"] is None
    details = await warehouse.get("/admin" + path)
    assert (
        details["tickets"][0]["description"] == "" and details["tickets"][0]["id"] == ticket["id"]
    )
    await warehouse.get("/admin/tickets", status=403)
    action = "/admin/tickets/" + ticket["id"]
    refund = {"action": "REFUND", "reply": "已核实原单"}
    await support.request("PUT", action, refund, status=403)
    await finance.request("PUT", action, refund, status=409)
    # 短缺、重复条目和破损品显式复入均回滚整单，已处理的第一批也不能提前增加。
    first, second = sorted(shipped["dispatchLots"], key=lambda lot: lot["quantity"])
    assert [first["quantity"], second["quantity"]] == [1, 3]
    entries = [
        {**first, "condition": "SEALED", "restock": True},
        {**second, "quantity": 2, "condition": "SEALED", "restock": True},
        {**second, "quantity": 1, "condition": "DAMAGED", "restock": False},
    ]
    body = {"items": entries, "evidence": "QA-100"}
    inspection = action + "/inspections"
    await support.post(inspection, body, status=403)
    await warehouse.post(inspection, {**body, "items": entries[:-1]}, status=409)
    await warehouse.post(inspection, {**body, "items": [*entries, entries[0]]}, status=422)
    await warehouse.post(
        inspection, {**body, "items": [*entries[:-1], {**entries[-1], "restock": True}]}, status=409
    )
    stock = "/admin/inventory-entries"
    assert (await warehouse.get(stock, orderId=ref))["total"] == 4

    # 不同员工同时验收，必须按原单锁和唯一约束只提交一次，另一方核对最新状态。
    async def submit(actor: Api, request_id: str) -> int:
        """只比较状态码，避免打印包含交接凭证的请求或回应。"""
        response = await actor.client.post(
            inspection, json=body, headers={**actor.headers, "X-Request-Id": request_id}
        )
        return response.status_code

    ids = [str(uuid4()), str(uuid4())]
    statuses = await asyncio.gather(submit(warehouse, ids[0]), submit(owner, ids[1]))
    assert sorted(statuses) == [200, 409]
    index = statuses.index(200)
    receipt = await [warehouse, owner][index].post(inspection, body, rid=ids[index])
    assert receipt["received"] == 4 and receipt["restocked"] == 3 and receipt["quarantined"] == 1
    assert (await buyer.get(path))["tickets"][0]["inspection"] == receipt
    await support.request("PUT", action, {"action": "REJECT", "reply": "拒绝"}, status=409)
    before = await warehouse.get(stock, orderId=ref)
    assert before["total"] == 9 and sum(line["physicalDelta"] for line in before["list"]) == -1
    rid = str(uuid4())
    for _ in range(2):
        assert (await finance.request("PUT", action, refund, rid=rid))["status"] == "RESOLVED"
    assert before == await warehouse.get(stock, orderId=ref)
    done = await buyer.get(path)
    assert (
        done["status"] == "COMPLETED" and done["paymentStatus"] == "REFUNDED" and done["shipments"]
    )
    assert "QA-100" not in str(done)


async def test_sensitive_lots_quarantined(api: Api) -> None:
    """药品和私密品只能隔离，已召回日用品也不得因仓配勾选而重新销售。"""
    owner = await api.admin()
    buyer = await (await api.buyer()).adult()
    departments = ["DAILY", "PRIVATE", "OTC"]
    daily, private, otc = [await buyer.sku(name) for name in departments]
    shipped = await shipment(
        buyer, owner, [{"skuId": key, "quantity": 1} for key in (daily, private, otc)], departments
    )
    path = "/orders/" + shipped["id"]
    ticket = await buyer.post(
        path + "/tickets",
        {"kind": "REFUND", "skuId": daily, "returnRequested": True, "description": "整单退回"},
    )
    action = "/admin/tickets/" + ticket["id"]
    entries = [
        {**item, "condition": "SEALED", "restock": False} for item in shipped["dispatchLots"]
    ]
    movement = (await owner.get("/admin/inventory-entries", orderId=shipped["id"], skuId=daily))[
        "list"
    ][0]
    await owner.post("/admin/batches/" + movement["batchId"] + "/recalls", {"reason": "测试召回"})
    for key in (private, otc, daily):
        disallowed = [{**item, "restock": item["skuId"] == key} for item in entries]
        await owner.post(
            action + "/inspections", {"evidence": "测试", "items": disallowed}, status=409
        )
    received = await owner.post(action + "/inspections", {"evidence": "测试", "items": entries})
    assert received["quarantined"] == 3 and not received["restocked"]
    await owner.request("PUT", action, {"action": "REFUND", "reply": "已退"})
    final = await buyer.get(path)
    assert (
        final["status"] == "SHIPPED"
        and final["paymentStatus"] == "REFUNDED"
        and not final["canConfirm"]
    )
