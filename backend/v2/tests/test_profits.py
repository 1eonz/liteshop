"""在隔离店核对成本未知、手工修订、跨批采购成本与退款净额。"""

from uuid import uuid4

from qihe.repositories.base import now
from qihe.services.books import STORE_TIME
from tests.client import Api
from tests.employees import employee
from tests.test_supply import draft_purchase, receive

REPORT = "/admin/reports/profit"


def business_day() -> str:
    """以店铺自然日选择刚登记的模拟收款。"""
    return now().astimezone(STORE_TIME).date().isoformat()


async def test_cost_revisions(api: Api) -> None:
    """初始未知不是零。修改成本须在本店原单核对，修订号只动成本版本。"""
    owner, buyer = await api.admin(), await api.buyer()
    finance = await employee(api, owner, "FINANCE")
    manager = await employee(api, owner, "MANAGER")
    sku = await buyer.sku()
    order = await buyer.order(sku, 2)
    path = "/admin/orders/" + order["id"] + "/costs"
    edit = {"revision": 1, "shippingCents": 499, "reason": "本机运单"}
    await finance.request("PUT", path, edit, status=409)
    await buyer.pay(order["id"])
    day = business_day()
    await manager.get(REPORT, day=day, status=403)
    await manager.request("PUT", path, edit, status=403)
    other = await api.admin("songyu")
    await other.request("PUT", path, edit, status=404)
    assert (await other.get(REPORT, day=day))["total"] == 0
    report = await finance.get(REPORT, day=day)
    assert report["pending"] == 1 and report["profitCents"] is None
    assert report["costCents"] is None and report["shippingCents"] is None
    rid = str(uuid4())
    for _ in range(2):
        await finance.request("PUT", path, edit, rid=rid)
    await finance.request("PUT", path, edit, status=409)
    await finance.request(
        "PUT",
        path,
        {"revision": 2, "reason": "手工核对", "unitCents": 100, "skuId": "未知"},
        status=422,
    )
    await finance.request(
        "PUT", path, {"revision": 2, "reason": "手工核对", "unitCents": 1200, "skuId": sku}
    )
    result = await finance.get(REPORT, day=day, orderId=order["id"])
    assert result["pending"] == 0 and result["list"][0]["revision"] == 3
    assert result["profitCents"] == order["totalCents"] - 2400 - 499
    assert result["paidCents"] == order["totalCents"] and result["refundedCents"] == 0
    assert (await buyer.get("/orders/" + order["id"]))["totalCents"] == result["paidCents"]
    # 整单退款后留存件数和货品成本清零。财务登记的实付物流仍是历史费用。
    ticket = await buyer.post(
        "/orders/" + order["id"] + "/tickets",
        {"kind": "REFUND", "skuId": sku, "description": "整单退回"},
    )
    await owner.request(
        "PUT", "/admin/tickets/" + ticket["id"], {"action": "REFUND", "reply": "本机核退"}
    )
    final = await finance.get(REPORT, day=day)
    assert final["paidCents"] == final["refundedCents"] == order["totalCents"]
    assert final["costCents"] == 0 and final["profitCents"] == -499


async def test_purchase_price_partial_return(api: Api) -> None:
    """前两件来自同一采购批号。按件退回后只扣已核实的一件，实收本身不改利润。"""
    owner, buyer = await api.admin(), await api.buyer()
    sku = await buyer.sku()
    await receive(owner, await draft_purchase(owner, sku))
    order = await buyer.order(sku, 2)
    await buyer.pay(order["id"])
    day = business_day()
    path = "/orders/" + order["id"]
    await owner.request(
        "PUT",
        "/admin" + path + "/costs",
        {"revision": 1, "reason": "实际支出", "shippingCents": 400},
    )
    before = await owner.get(REPORT, day=day)
    assert before["costCents"] == 1600 and before["profitCents"] == order["totalCents"] - 2000
    await owner.post(
        "/admin" + path + "/shipments",
        {"shipments": [{"department": "DAILY", "carrier": "顺丰", "trackingNo": "LOCAL53"}]},
    )
    ticket = await buyer.post(
        path + "/tickets",
        {
            "kind": "REFUND",
            "skuId": sku,
            "description": "退一件",
            "returnQuantity": 1,
            "returnRequested": True,
        },
    )
    action = "/admin/tickets/" + ticket["id"]
    await owner.post(
        action + "/inspections",
        {
            "items": [
                {
                    "skuId": sku,
                    "lotNo": "LOCAL52",
                    "quantity": 1,
                    "condition": "SEALED",
                    "restock": True,
                }
            ],
            "evidence": "本机收货",
        },
    )
    assert await owner.get(REPORT, day=day) == before
    await owner.request("PUT", action, {"action": "REFUND", "reply": "核实一件"})
    after = await owner.get(REPORT, day=day)
    assert after["list"][0]["returned"] == 1
    assert after["costCents"] == 800 and after["refundedCents"] == ticket["refundCents"]
    assert after["profitCents"] == order["totalCents"] - ticket["refundCents"] - 1200


async def test_profit_pages(api: Api) -> None:
    """两行共摊奇数物流支出。商品过滤与越界页不能改变整单计算口径。"""
    owner, buyer = await api.admin(), await api.buyer()
    first, second = await buyer.sku(), await buyer.sku(index=1)
    items = [{"skuId": first, "quantity": 1}, {"skuId": second, "quantity": 2}]
    order = await buyer.post("/orders", await buyer.draft(items))
    await buyer.pay(order["id"])
    await owner.request(
        "PUT",
        "/admin/orders/" + order["id"] + "/costs",
        {"revision": 1, "reason": "尾分验证", "shippingCents": 401},
    )
    day = business_day()
    report = await owner.get(REPORT, day=day)
    assert report["total"] == 2 and report["shippingCents"] == 401
    assert sum(row["paidCents"] for row in report["list"]) == order["totalCents"]
    assert sum(row["shippingCents"] for row in report["list"]) == 401
    assert sum(row["freightCents"] for row in report["list"]) == order["freightCents"]
    page = await owner.get(REPORT, day=day, page=3, size=1)
    assert page["list"] == [] and page["total"] == 2 and page["shippingCents"] == 401
    line = report["list"][0]
    filtered = await owner.get(REPORT, day=day, productId=line["productId"])
    assert filtered["list"] == [line] and filtered["shippingCents"] == line["shippingCents"]
