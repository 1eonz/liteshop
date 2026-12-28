"""分次退款使用真实本机订单，独立核对原批次余额、实收流水、日账和销售排行。"""

from datetime import timedelta
from uuid import uuid4

from sqlalchemy import update

from qihe.core.config import Settings
from qihe.models.funds import Refund
from qihe.repositories.base import now
from qihe.services.books import STORE_TIME
from qihe.services.context import Runtime
from tests.client import Api, Json
from tests.offline import OfflineChannel, notify, offline_app
from tests.test_freight import rule
from tests.test_return_inspections import shipment


def returned_part(sku: str, lot: str, quantity: int) -> Json:
    """仅提供实收所需的规格、批号和处置，金额完全交由原单计算。"""
    return {
        "evidence": "交接复核",
        "items": [
            {
                "skuId": sku,
                "lotNo": lot,
                "quantity": quantity,
                "restock": True,
                "condition": "SEALED",
            }
        ],
    }


async def test_three_refunds(api: Api, runtime: Runtime) -> None:
    """原单成交 5296 分，四件分三次退，第二笔复用同一批，运费只随最后一笔退回。"""
    owner, buyer = await api.admin(), await api.buyer()
    sku = await buyer.sku()
    rules = [rule(firstUnits=4, firstCents=900), rule("OTC"), rule("PRIVATE")]
    await owner.request("PUT", "/admin/freight", {"revision": 1, "rules": rules})
    order = await buyer.order(sku, 4)
    path = "/orders/" + order["id"]
    admin = "/admin" + path
    await owner.post(
        admin + "/changes",
        {"action": "PRICE", "skuId": sku, "priceCents": 1099, "revision": 1, "reason": "成交折让"},
    )
    await buyer.pay(order["id"])
    shipped = await owner.post(
        admin + "/shipments",
        {"shipments": [{"department": "DAILY", "carrier": "顺丰", "trackingNo": "TEST"}]},
    )
    assert shipped["totalCents"] == 5296
    first, second = sorted(shipped["dispatchLots"], key=lambda lot: lot["quantity"])
    assert [first["quantity"], second["quantity"]] == [1, 3]
    tickets = path + "/tickets"
    body = {"skuId": sku, "kind": "REFUND", "returnRequested": True, "description": "按件退回"}
    for bad in (True, 0, -1, 1.5, None):
        await buyer.post(tickets, {**body, "returnQuantity": bad}, status=422)
    await buyer.post(tickets, {**body, "returnQuantity": 1, "returnRequested": False}, status=422)
    await buyer.post(tickets, {**body, "returnQuantity": 5}, status=409)
    balance = 0
    day = now().astimezone(STORE_TIME).date()
    for index, (quantity, lot, amount, remaining) in enumerate(
        ((1, second, 1099, 3), (2, second, 2198, 1), (1, first, 1999, 0))
    ):
        if index:
            await buyer.post(tickets, body, status=409)
        request = {**body, "returnQuantity": quantity}
        rid = str(uuid4())
        ticket = await buyer.post(tickets, request, rid=rid)
        assert ticket["refundCents"] == amount and not ticket["refundVerified"]
        await buyer.post(tickets, request, status=409)
        action = "/admin/tickets/" + ticket["id"]
        if not remaining:
            await owner.post(
                action + "/inspections", returned_part(sku, second["lotNo"], 1), status=409
            )
        receipt = await owner.post(
            action + "/inspections", returned_part(sku, lot["lotNo"], quantity)
        )
        assert receipt["received"] == receipt["restocked"] == quantity
        assert (await buyer.get(path))["refundedCents"] == balance
        reply = {"action": "REFUND", "reply": "核实退回"}
        key = str(uuid4())
        for _ in range(2):
            result = await owner.request("PUT", action, reply, rid=key)
            assert result["refundVerified"] and result["refundCents"] == amount
        assert (await buyer.post(tickets, request, rid=rid))["refundVerified"]
        balance += amount
        detail = await owner.get(admin)
        assert detail["refundedCents"] == balance
        assert detail["paymentStatus"] == ("SUCCESS" if remaining else "REFUNDED")
        assert sum(row["returnableQuantity"] for row in detail["dispatchLots"]) == remaining
        assert detail["groups"][0]["items"][0]["returnableQuantity"] == remaining
        report = await owner.get("/admin/reports/sales")
        if remaining:
            assert report["products"][0]["quantity"] == remaining
            assert report["products"][0]["subtotalCents"] == remaining * 1099
        else:
            assert not report["products"]
        if index == 0:
            # 将已成功的一笔移到前一天。第二天的账单不得把前一笔重记成全单。
            async with runtime.sessions.begin() as db:
                await db.execute(update(Refund).values(verified_at=now() - timedelta(days=1)))
    journal = await owner.get("/admin/funds", day=day.isoformat())
    assert sorted(row["amountCents"] for row in journal["list"]) == [1999, 2198, 5296]
    assert (await owner.get("/admin/funds", day=(day - timedelta(days=1)).isoformat()))["list"][0][
        "amountCents"
    ] == 1099
    await buyer.post(tickets, {**body, "returnQuantity": 1}, status=409)


async def test_only_completed_group_freight(api: Api) -> None:
    """混单仅退清药品组，不能返还日用组运费或将药品复入库存。"""
    owner, buyer = await api.admin(), await api.buyer()
    daily, otc = await buyer.sku(), await buyer.sku("OTC")
    order = await shipment(
        buyer, owner, [{"skuId": key, "quantity": 1} for key in (daily, otc)], ["DAILY", "OTC"]
    )
    group = next(g for g in order["groups"] if g["department"] == "OTC")
    ticket = await buyer.post(
        "/orders/" + order["id"] + "/tickets",
        {
            "kind": "REFUND",
            "skuId": otc,
            "description": "单件",
            "returnQuantity": 1,
            "returnRequested": True,
        },
    )
    assert ticket["refundCents"] == group["freightCents"] + group["items"][0]["priceCents"]
    path = "/admin/tickets/" + ticket["id"] + "/inspections"
    for lot in order["dispatchLots"]:
        body = returned_part(lot["skuId"], lot["lotNo"], 1)
        await owner.post(path, body, status=409)
        if lot["skuId"] == otc:
            body["items"][0]["restock"] = False
            otc_body = body
    assert (await owner.post(path, otc_body))["quarantined"] == 1


async def test_partial_wechat_replay(settings: Settings) -> None:
    """首笔核销回执迟到时不能查第二笔。后续仅按未决编号继续核实，不重复提交。"""
    channel = OfflineChannel()
    async with offline_app(settings, channel) as (api, _):
        buyer = await api.buyer(mode="WECHAT")
        owner = await api.admin()
        sku = await buyer.sku()
        order = await buyer.order(sku, 2)
        path = "/orders/" + order["id"]
        await buyer.post(path + "/payments")
        await notify(api)
        shipped = await owner.post(
            "/admin" + path + "/shipments",
            {"shipments": [{"department": "DAILY", "carrier": "顺丰", "trackingNo": "TEST43"}]},
        )
        earlier = ""
        key = str(uuid4())
        reply = {"action": "REFUND", "reply": "已受理"}
        for index, lot in enumerate(shipped["dispatchLots"]):
            ticket = await buyer.post(
                path + "/tickets",
                {
                    "skuId": sku,
                    "kind": "REFUND",
                    "description": "分次退",
                    "returnQuantity": 1,
                    "returnRequested": True,
                },
            )
            action = "/admin/tickets/" + ticket["id"]
            await owner.post(action + "/inspections", returned_part(sku, lot["lotNo"], 1))
            channel.refund_pending = True
            rid = str(uuid4())
            result = await owner.request("PUT", action, reply, rid=rid)
            assert result["status"] == "OPEN" and not result["refundVerified"]
            if earlier:
                assert (await owner.request("PUT", earlier, reply, rid=key))["refundVerified"]
            assert channel.refund_checks == index
            channel.refund_pending = False
            result = await owner.request("PUT", action, reply, rid=rid)
            assert result["refundVerified"]
            earlier, key = action, rid
        assert channel.refund_checks == len(set(channel.refund_submissions)) == 2
        assert (await buyer.get(path))["refundedCents"] == order["totalCents"]
