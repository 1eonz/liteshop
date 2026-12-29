"""隔离门店会员与券。通过实际交易验证占用、核销、部分退款、成交凭证及利润相符。"""

import asyncio
from datetime import timedelta
from uuid import uuid4

from qihe.repositories.base import now
from tests.client import ADDRESS, Api, Json
from tests.employees import employee
from tests.test_profits import business_day
from tests.test_supply import draft_purchase, receive

CAMPAIGNS = "/admin/campaigns"
MEMBER = "/membership"


def campaign(kind: str = "FIXED", value: int = 101) -> Json:
    """每次只发行一个名额，以便多账号领取或占用时核对上限。"""
    return {
        "name": "本机日用活动",
        "kind": kind,
        "thresholdCents": 1000,
        "value": value,
        "limit": 1,
        "startsAt": (now() - timedelta(hours=1)).isoformat(),
        "endsAt": (now() + timedelta(days=1)).isoformat(),
    }


async def checkout(buyer: Api, key: str, sku: str, count: int = 3) -> Json:
    """主动报出活动编号，报价与下单使用同一活动和收件省份。"""
    items = [{"skuId": sku, "quantity": count}]
    quote = await buyer.post("/quotes", {"province": "浙江省", "items": items, "campaignId": key})
    assert quote["discountCents"] == quote["groups"][0]["items"][0]["discountCents"]
    return {
        "items": items,
        "address": ADDRESS,
        "quoteToken": quote["quoteToken"],
        "totalCents": quote["totalCents"],
        "campaignId": key,
        "privateConsent": False,
        "otcConsent": False,
        "fromCart": False,
    }


async def test_claim_quota_and_membership(api: Api) -> None:
    """两个买家争用同一限额只发一份。同人重试不得额外占用，离会后暂不可用。"""
    owner, buyer, other = await api.admin(), await api.buyer(), await api.buyer()
    employee_user = await employee(api, owner, "WAREHOUSE")
    await employee_user.get(CAMPAIGNS, status=403)
    await employee_user.post(CAMPAIGNS, campaign(), status=403)
    await owner.post(CAMPAIGNS, campaign("PERCENT", 10000), status=422)
    created = await owner.post(CAMPAIGNS, campaign())
    assert (await (await api.admin("songyu")).get(CAMPAIGNS))["total"] == 0
    claim = {"action": "CLAIM", "campaignId": created["id"]}
    await buyer.request("PUT", MEMBER, claim, status=409)
    for customer in (buyer, other):
        await customer.request("PUT", MEMBER, {"action": "JOIN"})
    keys = [str(uuid4()), str(uuid4())]
    responses = await asyncio.gather(
        *(
            customer.client.put(
                MEMBER, headers={**customer.headers, "X-Request-Id": keys[index]}, json=claim
            )
            for index, customer in enumerate((buyer, other))
        )
    )
    assert sorted(r.status_code for r in responses) == [200, 409]
    index = 0 if responses[0].status_code == 200 else 1
    winner = (buyer, other)[index]
    repeated = await winner.request("PUT", MEMBER, claim, rid=keys[index])
    assert repeated["offers"][0]["status"] == "CLAIMED"
    assert (await owner.get(CAMPAIGNS))["list"][0]["claimed"] == 1
    await winner.request("PUT", MEMBER, {"action": "LEAVE"})
    assert not (await winner.get(MEMBER))["joined"]
    await winner.post(
        "/quotes",
        {
            "province": "浙江省",
            "items": [{"skuId": await winner.sku(), "quantity": 1}],
            "campaignId": created["id"],
        },
        status=409,
    )


async def test_discounted_returns_and_points(api: Api) -> None:
    """三件应付 4969 分，首件退 1656，余下两件退 3313 及运费，优惠和积分都不重复。"""
    owner, buyer = await api.admin(), await api.buyer()
    sku = await buyer.sku()
    await receive(owner, await draft_purchase(owner, sku))
    key = (await owner.post(CAMPAIGNS, campaign()))["id"]
    await buyer.request("PUT", MEMBER, {"action": "JOIN"})
    await buyer.request("PUT", MEMBER, {"action": "CLAIM", "campaignId": key})
    first = await buyer.post("/orders", await checkout(buyer, key, sku))
    assert first["subtotalCents"] == 4969
    await buyer.post("/orders/" + first["id"] + "/cancellations")
    assert (await buyer.get(MEMBER))["offers"][0]["status"] == "CLAIMED"
    order = await buyer.post("/orders", await checkout(buyer, key, sku))
    path = "/orders/" + order["id"]
    await owner.post(
        "/admin" + path + "/changes",
        {"action": "PRICE", "reason": "本机调价", "skuId": sku, "priceCents": 100, "revision": 1},
        status=409,
    )
    await buyer.pay(order["id"])
    assert (await buyer.get(MEMBER))["points"] == 49
    voucher = await buyer.get(path + "/voucher")
    assert sum(item["unitCents"] * item["quantity"] for item in voucher["lines"]) == 4969
    await owner.post(
        "/admin" + path + "/shipments",
        {"shipments": [{"department": "DAILY", "carrier": "顺丰", "trackingNo": "LOCAL54"}]},
    )
    for quantity, amount, points in [(1, 1656, 33), (2, 3313 + order["freightCents"], 0)]:
        ticket = await buyer.post(
            path + "/tickets",
            {
                "kind": "REFUND",
                "description": "本机按件退",
                "skuId": sku,
                "returnQuantity": quantity,
                "returnRequested": True,
            },
        )
        assert ticket["refundCents"] == amount
        action = "/admin/tickets/" + ticket["id"]
        await owner.post(
            action + "/inspections",
            {
                "items": [
                    {
                        "skuId": sku,
                        "lotNo": "LOCAL52",
                        "quantity": quantity,
                        "condition": "SEALED",
                        "restock": True,
                    }
                ],
                "evidence": "本机交接",
            },
        )
        await owner.request("PUT", action, {"action": "REFUND", "reply": "本机核实"})
        assert (await buyer.get(MEMBER))["points"] == points
        report = await owner.get("/admin/reports/profit", day=business_day())
        assert report["refundedCents"] == (1656 if quantity == 1 else order["totalCents"])
        products = (await owner.get("/admin/reports/sales"))["products"]
        if quantity == 1:
            assert products[0]["subtotalCents"] == 3313
        else:
            assert not products
    info = (await owner.get(CAMPAIGNS))["list"][0]
    assert (info["used"], info["reserved"]) == (1, 0)
    assert (await buyer.get(MEMBER))["offers"][0]["status"] == "USED"


async def test_reduction_and_pause(api: Api) -> None:
    """满减直接选用。资格变更、暂停及选错报价均不得新建订单，取消后名额归还。"""
    owner, buyer = await api.admin(), await api.buyer()
    sku = await buyer.sku()
    key = (await owner.post(CAMPAIGNS, campaign("FULL_REDUCTION", 500)))["id"]
    await buyer.request("PUT", MEMBER, {"action": "JOIN"})
    await buyer.request("PUT", MEMBER, {"action": "CLAIM", "campaignId": key}, status=409)
    await buyer.post(
        "/quotes",
        {
            "items": [{"skuId": await buyer.sku("OTC"), "quantity": 1}],
            "province": "浙江省",
            "campaignId": key,
        },
        status=409,
    )
    draft = await checkout(buyer, key, sku)
    await buyer.post("/orders", {k: v for k, v in draft.items() if k != "campaignId"}, status=409)
    await owner.request("PUT", CAMPAIGNS + "/" + key, {"revision": 1, "active": False})
    await buyer.post("/orders", draft, status=409)
    await owner.request("PUT", CAMPAIGNS + "/" + key, {"revision": 2, "active": True})
    await buyer.post("/orders", draft, status=409)
    order = await buyer.post("/orders", await checkout(buyer, key, sku))
    assert order["subtotalCents"] == 4570
    await buyer.post("/orders/" + order["id"] + "/cancellations")
    assert (await owner.get(CAMPAIGNS))["list"][0]["claimed"] == 0


async def test_percent_split(api: Api) -> None:
    """两行非整折扣，整单应付按万分比四舍五入，逐行分摊之和不丢失尾分。"""
    owner, buyer = await api.admin(), await api.buyer()
    key = (await owner.post(CAMPAIGNS, campaign("PERCENT", 7333)))["id"]
    await buyer.request("PUT", MEMBER, {"action": "JOIN"})
    await buyer.request("PUT", MEMBER, {"action": "CLAIM", "campaignId": key})
    lines = [{"skuId": await buyer.sku(index=i), "quantity": i + 1} for i in (0, 1)]
    quote = await buyer.post("/quotes", {"items": lines, "campaignId": key, "province": "浙江省"})
    rows = quote["groups"][0]["items"]
    original = sum(row["priceCents"] * row["quantity"] for row in rows)
    assert quote["subtotalCents"] == (original * 7333 + 5000) // 10000
    assert sum(row["discountCents"] for row in rows) == original - quote["subtotalCents"]
