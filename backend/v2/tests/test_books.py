"""单店日账和经营趋势，涵盖差异、重复核对、迟到款和跨日边界。"""

from datetime import timedelta
from uuid import uuid4

from sqlalchemy import update

from qihe.models.funds import Charge
from qihe.repositories.base import now
from qihe.services.books import STORE_TIME
from qihe.services.context import Runtime
from tests.client import Api, Json
from tests.employees import employee


def standard(row: Json) -> Json:
    """只抽取契约允许导入的四列，真实平台原始账单不能直接提交。"""
    return {key: row[key] for key in ("kind", "reference", "channelId", "amountCents")}


async def test_books_and_sales(api: Api, runtime: Runtime) -> None:
    """整单改价、普通退款和手工账单比较不能改变已核实收款。跨店未知单只标渠道单边。"""
    owner = await api.admin()
    finance = await employee(api, owner, "FINANCE")
    buyer = await api.buyer()
    day = now().astimezone(STORE_TIME).date()
    date = day.isoformat()
    funds = "/admin/funds"
    reports = "/admin/reports/sales"
    compare = "/admin/reconciliations"
    await finance.get(reports, status=403)
    await buyer.get(funds, day=date, status=403)
    await finance.get(funds, day="2026-02-30", status=422)
    await finance.get(compare, day=date, status=404)
    empty = await owner.get(reports)
    assert len(empty["days"]) == 7 and empty["products"] == []
    assert all(not item["paidCents"] for item in empty["days"])
    # 第二个规格为 100 抽，原价 2190 分，用其验证降价后的商品小计和原运费。
    product = (await buyer.get("/products", department="DAILY"))["list"][0]
    item = (await buyer.get("/products/" + product["id"]))["skus"][1]
    assert item["priceCents"] == 2190
    sku = item["id"]
    order = await buyer.order(sku, 3)
    await owner.post(
        "/admin/orders/" + order["id"] + "/changes",
        {"reason": "调低", "action": "PRICE", "revision": 1, "priceCents": 1800, "skuId": sku},
    )
    await buyer.pay(order["id"])
    other = await buyer.order(sku)
    await buyer.pay(other["id"])
    ticket = await buyer.post(
        "/orders/" + other["id"] + "/tickets",
        {"skuId": sku, "kind": "REFUND", "description": "申请退回"},
    )
    await finance.request(
        "PUT", "/admin/tickets/" + ticket["id"], {"action": "REFUND", "reply": "已受理"}
    )
    report = await owner.get(reports)
    today = report["days"][-1]
    assert today == {"day": date, "orderCount": 2, "paidCents": 8790, "refundCents": 2790}
    assert report["products"][0]["quantity"] == 3 and report["products"][0]["subtotalCents"] == 5400
    journal = await finance.get(funds, day=date)
    assert journal["total"] == 3
    assert (await finance.get(funds, day=date, size=1, page=5))["total"] == 3
    rows = [standard(row) for row in journal["list"]]
    body = {"day": date, "entries": rows}
    rid = str(uuid4())
    success = await finance.post(compare, body, rid=rid)
    assert success["matched"] == 3 and not success["differences"]
    for entries in (
        [*rows, rows[0]],
        [{**rows[0], "amountCents": -1}],
        [{**rows[0], "channelId": "  "}],
        [{**rows[0], "reference": "https://example.org"}],
    ):
        await finance.post(compare, {"day": date, "entries": entries}, status=422)
    mixed = [
        {**rows[0], "amountCents": 1},
        {**rows[1], "channelId": "DIFFERENT"},
        {**rows[2], "reference": "FOREIGN"},
    ]
    latest = await finance.post(compare, {"day": date, "entries": mixed})
    assert {item["reason"] for item in latest["differences"]} == {
        "AMOUNT",
        "LOCAL_ONLY",
        "CHANNEL_ONLY",
        "CHANNEL_ID",
    }
    assert await finance.post(compare, body, rid=rid) == success
    assert await finance.get(compare, day=date) == latest
    assert await finance.get(funds, day=date) == journal
    other_shop = await api.admin("songyu")
    assert not (await other_shop.get(funds, day=date))["list"]
    await other_shop.get(compare, day=date, status=404)
    # 核实时间以东八区记账日为准，隔日到账和需要复核的流水均不得回填原付款日。
    async with runtime.sessions.begin() as db:
        await db.execute(
            update(Charge)
            .where(Charge.order_id == order["id"])
            .values(needs_review=True, created_at=now() - timedelta(days=1))
        )
    previous = (day - timedelta(days=1)).isoformat()
    check = await finance.post(compare, {"day": previous, "entries": []})
    assert check["differences"][0]["reason"] == "REVIEW"
    assert not (await owner.get(reports))["products"]


async def test_late_refunds(api: Api) -> None:
    """构造真实微信离线取消后到账，补偿成功后按原退款流水登记，不能进入销量排行。"""
    from qihe.services.jobs import sweep
    from qihe.services.settlement import callback
    from tests.offline import OfflineChannel, offline_app

    channel = OfflineChannel()
    async with offline_app(api.config, channel) as (offline, runtime):
        buyer = await offline.buyer(mode="WECHAT")
        order = await buyer.order(await buyer.sku())
        path = "/orders/" + order["id"]
        await buyer.post(path + "/payments")
        await buyer.post(path + "/cancellations")
        await callback(runtime, {}, b"{}")
        await sweep(runtime)
        owner = await offline.admin()
        date = now().astimezone(STORE_TIME).date().isoformat()
        rows = (await owner.get("/admin/funds", day=date))["list"]
        assert len(rows) == 2 and {row["kind"] for row in rows} == {"CHARGE", "REFUND"}
        assert not (await owner.get("/admin/reports/sales"))["products"]
