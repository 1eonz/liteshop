"""隔离店铺服务通知、召回跟进、凭证和药学记录。全程只使用合成测试数据。"""

from dataclasses import replace
from uuid import uuid4

import pytest
from sqlalchemy import select, update

from qihe.core.config import Settings
from qihe.models.care import CareEntry, Notice
from qihe.models.catalog import Product
from qihe.models.orders import Order
from qihe.platform import notices as adapter
from qihe.schemas.care import DeliveryState
from qihe.services.context import Runtime
from tests.client import ADDRESS, Api
from tests.employees import employee
from tests.test_catalog import change
from tests.test_return_inspections import shipment

INBOX = "/notifications"


async def test_consent_and_retry(api: Api, monkeypatch: pytest.MonkeyPatch) -> None:
    """只重试失败渠道。重复提交、授权撤回、跨单或跨店均不能重发。"""
    owner = await api.admin()
    buyer, other = await api.buyer(), await api.buyer()
    await api.get(INBOX, status=401)
    await owner.get(INBOX, status=403)
    assert await buyer.get(INBOX) == {"revision": 1, "subscribe": False, "sms": False, "list": []}
    subscribe = {"revision": 1, "subscribe": True, "sms": True}
    key = str(uuid4())
    await buyer.request("PUT", INBOX, {**subscribe, "sms": 1}, status=422)
    selected = await buyer.request("PUT", INBOX, subscribe, rid=key)
    assert selected["revision"] == 2
    await buyer.request("PUT", INBOX, subscribe, status=409)
    await buyer.request("PUT", INBOX, {**subscribe, "sms": False}, rid=key, status=409)
    calls = []
    failed = True

    def attempt(settings: Settings, kind: str, channel: str) -> DeliveryState:
        """仅在内存模拟短信通道失败。跟踪事件类型，不记录任何用户输入。"""
        assert settings.test_schema and settings.mode == "LOCAL"
        calls.append((kind, channel))
        if channel == "SMS" and failed:
            raise OSError("离线替身失败")
        return "SIMULATED"

    monkeypatch.setattr(adapter, "deliver", attempt)
    sku = await buyer.sku()
    order = await shipment(buyer, owner, [{"skuId": sku, "quantity": 1}], ["DAILY"])
    care = "/admin/orders/" + order["id"] + "/care"
    notice = (await buyer.get(INBOX))["list"][0]
    assert notice["subscriptionState"] == "SIMULATED" and notice["smsState"] == "FAILED"
    assert not (await other.get(INBOX))["list"]
    await (await api.admin("songyu")).get(care, status=404)
    second = await buyer.order(sku)
    retry = {"kind": "RETRY", "note": "补查", "noticeId": notice["id"]}
    await owner.post("/admin/orders/" + second["id"] + "/care", retry, status=404)
    failed = False
    rid = str(uuid4())
    result = await owner.post(care, retry, rid=rid)
    assert result["notices"][0]["smsState"] == "SIMULATED" and len(result["records"]) == 1
    assert result == await owner.post(care, retry, rid=rid)
    await owner.post(care, retry, status=409)
    assert calls == [("SHIPMENT", "SUBSCRIBE"), ("SHIPMENT", "SMS"), ("SHIPMENT", "SMS")]
    # 服务通知发送失败后买家撤回授权。重放旧的授权写请求不能恢复已撤回选项。
    failed = True
    ticket = await buyer.post(
        "/orders/" + order["id"] + "/tickets",
        {"skuId": sku, "kind": "QUALITY", "description": "反馈"},
    )
    await owner.request(
        "PUT", "/admin/tickets/" + ticket["id"], {"action": "RESOLVE", "reply": "已处理"}
    )
    closed = await buyer.request("PUT", INBOX, {"revision": 2, "subscribe": False, "sms": False})
    assert closed == await buyer.request("PUT", INBOX, subscribe, rid=key)
    assert "反馈" not in str(closed) and "已处理" not in str(closed)
    notice = closed["list"][0]
    assert notice["kind"] == "SERVICE" and notice["smsState"] == "FAILED"
    result = await owner.post(care, {**retry, "noticeId": notice["id"]})
    assert result["notices"][0]["smsState"] == "DISABLED" and len(calls) == 5


async def test_recall_follow_up(api: Api, runtime: Runtime) -> None:
    """召回从原批次到关联订单只产生一次中性通知。跟进只可引用该单的召回通知。"""
    owner = await api.admin()
    support = await employee(api, owner, "SUPPORT")
    warehouse = await employee(api, owner, "WAREHOUSE")
    buyer = await api.buyer()
    sku = await buyer.sku()
    order = await shipment(buyer, owner, [{"skuId": sku, "quantity": 1}], ["DAILY"])
    path = "/admin/orders/" + order["id"] + "/care"
    await warehouse.get(path, status=403)
    event = (await support.get(path))["notices"][0]
    body = {
        "kind": "FOLLOW_UP",
        "noticeId": event["id"],
        "note": "需要手工复核",
        "outcome": "UNREACHED",
    }
    await warehouse.post(path, body, status=403)
    await support.post(path, body, status=409)
    lot = (await owner.get("/admin/inventory-entries", orderId=order["id"]))["list"][0]["batchId"]
    rid = str(uuid4())
    for _ in range(2):
        recalled = await warehouse.post(
            "/admin/batches/" + lot + "/recalls", {"reason": "合成召回"}, rid=rid
        )
        assert recalled["affectedOrders"] == [order["id"]]
    inbox = await buyer.get(INBOX)
    assert [n["kind"] for n in inbox["list"]] == ["RECALL", "SHIPMENT"]
    assert "batchId" not in str(inbox) and "合成召回" not in str(inbox)
    notice = (await support.get(path))["notices"][0]
    assert (
        notice["batchId"] == lot and notice["smsState"] == notice["subscriptionState"] == "DISABLED"
    )
    body["noticeId"] = notice["id"]
    await support.post(path, {**body, "outcome": None}, status=422)
    await support.post(path, {**body, "note": "   "}, status=422)
    for state in ("UNREACHED", "CONTACTED", "DISPOSED"):
        rid = str(uuid4())
        note = {**body, "outcome": state}
        result = await support.post(path, note, rid=rid)
        assert result == await support.post(path, note, rid=rid)
        assert result["records"][0]["outcome"] == state and result["records"][0]["actorId"]
    await support.post(path, body, status=409)
    assert len((await owner.get(path))["records"]) == 3
    assert "需要手工复核" not in str(await buyer.get(INBOX))
    async with runtime.sessions() as db:
        assert all(
            "需要手工复核" not in encrypted
            for encrypted in await db.scalars(select(CareEntry.note_secret))
        )


async def test_sale_evidence_and_pharmacy(api: Api, runtime: Runtime) -> None:
    """建单后更改产品资料不污染原凭证。药学服务必须具备本店经营权及在岗药师。"""
    owner = await api.admin()
    support = await employee(api, owner, "SUPPORT")
    buyer = await api.buyer()
    otc = await buyer.sku("OTC")
    order = await buyer.order(otc)
    path = "/orders/" + order["id"]
    voucher = path + "/voucher"
    care = "/admin" + path + "/care"
    note = {"kind": "PHARMACY", "note": "当班药师已核实资料"}
    await buyer.get(voucher, status=409)
    await owner.post(care, note, status=409)
    await buyer.pay(order["id"])
    await (await api.buyer()).get(voucher, status=404)
    await owner.get(voucher, status=403)
    before = await buyer.get(voucher)
    line = before["lines"][0]
    assert line["approvalNo"] and line["manufacturer"] and not line["lots"]
    assert before["paidCents"] == order["totalCents"] and not before["refundedCents"]
    assert ADDRESS["phone"] not in str(before) and ADDRESS["detail"] not in str(before)
    shipped = await owner.post(
        "/admin" + path + "/shipments",
        {"shipments": [{"department": "OTC", "carrier": "顺丰", "trackingNo": "TEST"}]},
    )
    line["lots"] = [row["lotNo"] for row in shipped["dispatchLots"]]
    async with runtime.sessions.begin() as db:
        await db.execute(
            update(Product).where(Product.department == "OTC").values(manufacturer="新资料")
        )
    assert before == await buyer.get(voucher)
    await support.post(care, note, status=403)
    await owner.post(care, {**note, "noticeId": "无关"}, status=422)
    saved = await owner.post(care, note)
    assert saved["voucher"] == before and saved["records"][0]["outcome"] == "NOT_APPLICABLE"
    assert note["note"] not in str(await buyer.get(INBOX))
    await change(owner, True, True, False)
    await owner.post(care, note, status=403)
    # 升级前没有专用快照。即便现有商品完整也不能替历史单补写厂家和批准文号。
    async with runtime.sessions.begin() as db:
        await db.execute(update(Order).where(Order.id == order["id"]).values(sale_evidence=None))
    historical = await buyer.get(voucher)
    assert not historical["lines"][0]["approvalNo"] and not historical["lines"][0]["manufacturer"]


async def test_private_voucher_and_recent_limit(api: Api, runtime: Runtime) -> None:
    """私密凭证重复核验声明。买家列表只读最近五十条，正式配置不模拟通知。"""
    buyer = await api.buyer()
    adult = await buyer.adult()
    ref = (await adult.order(await adult.sku("PRIVATE")))["id"]
    await adult.pay(ref)
    path = "/orders/" + ref + "/voucher"
    await buyer.get(path, status=403)
    assert (await adult.get(path))["lines"]
    async with runtime.sessions.begin() as db:
        db.add_all(
            Notice(
                order_id=ref,
                kind="SERVICE",
                source=uuid4().hex,
                subscription_state="DISABLED",
                sms_state="DISABLED",
            )
            for _ in range(51)
        )
    assert len((await buyer.get(INBOX))["list"]) == 50
    release = replace(runtime.config, profile="RELEASE", mode="WECHAT", test_schema="")
    assert adapter.deliver(release, "RECALL", "SMS") == "DISABLED"
