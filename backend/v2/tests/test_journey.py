"""跨域购买路径，携带真实幂等请求号，以 HTTP 结果和仓库数量共同验证。"""

from uuid import uuid4

from tests.client import ADDRESS, Api


async def test_order_to_shipment_and_service(api: Api) -> None:
    """一笔跨三个履约组的订单从购物车完成收货、投诉和处理，重试不重复扣货。"""
    buyer = await (await api.buyer()).adult()
    admin = await api.admin()
    departments = ("DAILY", "PRIVATE", "OTC")
    ids = [await buyer.sku(dept) for dept in departments]
    items = [{"skuId": sku_id, "quantity": 2} for sku_id in ids]
    for sku_id in ids:
        await buyer.request("PUT", f"/cart/items/{sku_id}", {"mode": "ADD", "quantity": 2})
    draft = await buyer.draft(items, from_cart=True)
    rid = str(uuid4())
    order = await buyer.post("/orders", draft, rid=rid)
    assert order["status"] == "PENDING_PAYMENT" and order["canPay"]
    assert len(order["groups"]) == 3 and order["freightCents"] == 2400
    assert (await buyer.get("/cart"))["items"] == []
    assert (await buyer.post("/orders", draft, rid=rid))["id"] == order["id"]
    reference = "/orders/" + order["id"]
    assert (await admin.get("/admin" + reference))["deliveryAddress"] is None
    assert (await buyer.get("/orders"))["total"] == 1
    assert await _batches(admin, ids[0]) == [(1, 1), (39, 1)]
    # 首次取消收银台不释放原单占用；第二次延迟结果必须查证才推进交易。
    cancelled = await buyer.pay(order["id"], "CANCEL")
    assert cancelled["paymentStatus"] == "UNPAID" and cancelled["canPay"]
    pending = await buyer.pay(order["id"], "PENDING")
    assert pending["paymentStatus"] == "PENDING" and pending["status"] == "PENDING_PAYMENT"
    paid = await buyer.post(reference + "/payment-checks")
    assert paid["status"] == "PAID" and paid["paymentStatus"] == "SUCCESS"
    await buyer.post(reference + "/cancellations", status=409)
    assert (await admin.get("/admin" + reference))["deliveryAddress"] == ADDRESS
    assert (await admin.get("/admin/orders"))["list"][0]["id"] == order["id"]
    assert (await admin.get("/admin/summary"))["paidCents"] == paid["totalCents"]
    shipments = [
        {"department": dept, "carrier": "顺丰", "trackingNo": f"TEST-{i}"}
        for i, dept in enumerate(departments)
    ]
    await admin.post("/admin" + reference + "/shipments", {"shipments": shipments[:2]}, status=422)
    assert await _batches(admin, ids[0]) == [(1, 1), (39, 1)]
    shipping_id = str(uuid4())
    for _ in range(2):
        shipped = await admin.post(
            "/admin" + reference + "/shipments", {"shipments": shipments}, rid=shipping_id
        )
        assert shipped["status"] == "SHIPPED" and shipped["deliveryAddress"] is None
    await admin.post("/admin" + reference + "/shipping-checks")
    assert await _batches(admin, ids[0]) == [(0, 0), (38, 0)]
    assert (await buyer.post(reference + "/receipts"))["status"] == "COMPLETED"
    await buyer.post(
        reference + "/tickets",
        {"kind": "REFUND", "skuId": ids[0], "description": "未发货退款"},
        status=409,
    )
    ticket = await buyer.post(
        reference + "/tickets",
        {"kind": "QUALITY", "skuId": ids[1], "description": "请处理演示投诉"},
    )
    assert (await admin.get("/admin/tickets"))["total"] == 1
    await admin.request(
        "PUT", "/admin/tickets/" + ticket["id"], {"action": "RESOLVE", "reply": "已登记"}
    )
    done = await buyer.get(reference)
    assert done["tickets"][0]["status"] == "RESOLVED"
    log = await admin.get("/admin/audit-logs", size=100)
    assert sum(row["action"] == "shipOrder" for row in log["list"]) == 1
    assert "演示投诉" not in str(log) and ADDRESS["phone"] not in str(log)


async def _batches(admin: Api, sku: str) -> list[tuple[int, int]]:
    """以批次原始实物和锁定量佐证先到期先分配，而不只看总库存。"""
    products = await admin.get("/admin/products")
    item = next(s for p in products["list"] for s in p["skus"] if s["id"] == sku)
    return [(b["physical"], b["locked"]) for b in item["batches"]]
