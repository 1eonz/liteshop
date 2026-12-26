"""验证分页前的权限过滤、资料判断、字面搜索以及并发更改时的一致性。"""

import asyncio

from sqlalchemy import update

from qihe.models.catalog import Batch, Product
from qihe.models.orders import Order
from qihe.services.catalog import cutoff
from qihe.services.context import Runtime
from tests.client import Api, Json, validator
from tests.test_catalog import change
from tools.seed import make_product


async def status_page(api: Api, path: str, status: str) -> Json:
    """显式传送状态筛选，避免与通用测试客户端的预期 HTTP 状态同名。"""
    response = await api.client.get(path, params={"status": status, "size": 1}, headers=api.headers)
    assert response.status_code == 200
    payload = response.json()
    assert validator("get", path, True).is_valid(payload)
    data: Json = payload["data"]
    return data


async def test_page_visibility_and_search(api: Api, runtime: Runtime) -> None:
    """标题、副标题和特殊字符按字面匹配；缺资料、下架及未声明商品均不得出现在总数中。"""
    admin = await api.admin()
    buyer = await (await api.buyer()).adult()
    original = (await admin.get("/admin/products"))["list"]
    # 保留两个正常样例，覆盖资料白名单、受限类目和缺少规格的各种不可见原因。
    hidden: dict[int, dict[str, str | bool]] = {
        1: {"description": "　\t "},
        2: {"image_key": "missing"},
        3: {"published": False},
        4: {"warning": "\u00a0"},
        6: {"approval_no": "\n"},
        7: {"manufacturer": "  "},
        8: {"instructions": "　"},
    }
    async with runtime.sessions.begin() as db:
        await db.execute(
            update(Product)
            .where(Product.id == original[0]["id"])
            .values(title="A%_\\B演示", subtitle="Aa标签")
        )
        for index, patch in hidden.items():
            await db.execute(
                update(Product).where(Product.id == original[index]["id"]).values(**patch)
            )
        empty = make_product("qihe", 1)
        empty.skus = []
        db.add(empty)
    assert (await admin.get("/admin/products", size=1))["total"] == 10
    assert (await admin.get("/admin/summary"))["activeProducts"] == 2
    assert (await api.get("/products", size=1))["total"] == 1
    assert (await api.get("/products", department="PRIVATE"))["total"] == 0
    for query in ("%", "_", "\\", "a%_\\b", " AA标签 ", "示 aa"):
        result = await buyer.get("/products", q=query)
        assert result["total"] == 1 and result["list"][0]["id"] == original[0]["id"]
    assert (await buyer.get("/products", q="\x00"))["total"] == 0
    second = await buyer.get("/products", size=1, page=2)
    assert second["total"] == 2 and second["list"][0]["id"] == original[5]["id"]
    for index in hidden:
        await buyer.get("/products/" + original[index]["id"], status=404)
    assert (await buyer.get("/products", size=100, page=10**22))["list"] == []
    assert (await admin.get("/admin/products", page=2, size=10))["total"] == 10
    await admin.request(
        "PUT",
        "/admin/products/" + original[1]["id"],
        {"published": True, "revision": 1},
        status=409,
    )


async def test_snapshot_and_inventory_aggregation(api: Api, runtime: Runtime) -> None:
    """写事务尚未提交时，列表和汇总可读原快照；提交后识别到期、召回、锁定及 5 件边界。"""
    admin = await api.admin()
    await change(admin, True, True, False)
    products = (await admin.get("/admin/products"))["list"]
    assert not (await api.get("/products", department="OTC"))["list"][0]["available"]
    first, second = products[0]["skus"]
    third = products[1]["skus"][0]
    async with runtime.sessions.begin() as db:
        await db.execute(
            update(Product).where(Product.id == products[2]["id"]).values(published=False)
        )
        # 第一规格全部临期，第二规格全部召回，第三规格先占用至剩六件。
        await db.execute(
            update(Batch).where(Batch.sku_id == first["id"]).values(expires_on=cutoff())
        )
        await db.execute(update(Batch).where(Batch.sku_id == second["id"]).values(recalled=True))
        await db.execute(
            update(Batch).where(Batch.id == third["batches"][1]["id"]).values(locked=34)
        )
        async with asyncio.timeout(5):
            public = await api.get("/products")
            old = await admin.get("/admin/summary")
            assert public["total"] == 7 and public["list"][0]["available"]
            assert old["activeProducts"] == 9 and old["lowStock"] == 0
    after = await api.get("/products")
    assert not after["list"][0]["available"] and after["total"] == 6
    assert after["list"][0]["priceCents"] == first["priceCents"]
    result = await admin.get("/admin/summary")
    assert result["activeProducts"] == 8 and result["lowStock"] == 2
    async with runtime.sessions.begin() as db:
        await db.execute(
            update(Batch).where(Batch.id == third["batches"][1]["id"]).values(locked=35)
        )
    assert (await admin.get("/admin/summary"))["lowStock"] == 3
    await change(admin, False, False)
    assert (await admin.get("/admin/summary"))["activeProducts"] == 3


async def test_order_ticket_and_audit_pages(api: Api, runtime: Runtime) -> None:
    """总数遵守买家、门店及状态范围，超出末页不丢总数，退款中保留实收且不能算待发货。"""
    buyer = await api.buyer()
    other = await api.buyer()
    admin = await api.admin()
    foreign = await api.admin("songyu")
    sku = await buyer.sku()
    order = await buyer.order(sku)
    await buyer.pay(order["id"])
    path = "/orders/" + order["id"]
    await buyer.order(sku)
    third = await other.order(sku)
    await other.pay(third["id"])
    created = [
        await buyer.post(
            path + "/tickets", {"kind": "SERVICE", "description": str(i), "skuId": sku}
        )
        for i in range(3)
    ]
    await admin.request(
        "PUT", "/admin/tickets/" + created[0]["id"], {"action": "RESOLVE", "reply": "已回复"}
    )
    assert (await buyer.get("/orders", size=1))["total"] == 2
    assert (await other.get("/orders", size=1))["total"] == 1
    assert (await admin.get("/admin/orders", size=1))["total"] == 3
    assert (await status_page(buyer, "/orders", "PAID"))["total"] == 1
    assert (await status_page(admin, "/admin/tickets", "OPEN"))["total"] == 2
    assert (await admin.get("/admin/tickets", size=1, page=2))["list"][0]["id"] == created[1]["id"]
    for route in ("/admin/orders", "/admin/tickets", "/admin/audit-logs"):
        first = await admin.get(route, size=1)
        empty = await admin.get(route, size=1, page=first["total"] + 1)
        assert empty["total"] == first["total"] > 1 and empty["list"] == []
    assert (await foreign.get("/admin/orders"))["total"] == 0
    assert (await foreign.get("/admin/tickets"))["total"] == 0
    assert (await foreign.get("/admin/summary"))["paidCents"] == 0
    # 在专库构造已受理的退款中状态，再验证跨订单金额总和超出契约范围的明确拒绝。
    async with runtime.sessions.begin() as db:
        await db.execute(
            update(Order).where(Order.id == order["id"]).values(payment_status="REFUNDING")
        )
    metrics = await admin.get("/admin/summary")
    assert metrics["paidCents"] == third["totalCents"] + order["totalCents"]
    assert metrics["pendingShipment"] == 1 and metrics["openTickets"] == 2
    async with runtime.sessions.begin() as db:
        await db.execute(
            update(Order)
            .where(Order.id == order["id"])
            .values(
                subtotal_cents=2147483647,
                total_cents=2147483647,
                freight_cents=0,
            )
        )
    await admin.get("/admin/summary", status=409)
