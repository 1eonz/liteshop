"""配置缺失、平台拒绝、证据撤销和异常恢复的隔离核验。"""

from dataclasses import replace
from datetime import timedelta
from uuid import uuid4

import pytest
from sqlalchemy import select, update

from qihe.core import config
from qihe.core.config import Settings
from qihe.models.base import now
from qihe.models.catalog import Batch
from qihe.models.checkout import Address
from qihe.models.funds import Ticket
from qihe.models.identity import Login
from qihe.models.orders import Order
from qihe.services.context import Runtime
from tests.client import ADDRESS, Api
from tests.test_journey import _batches


def test_incomplete_configuration_fails_closed(monkeypatch: pytest.MonkeyPatch) -> None:
    """缺少微信凭据、非法库名和模式错误都必须停止，不能串用本机默认配置。"""
    baseline = Settings.load()
    values = {**baseline.values}

    def read_local(*args: object, **kwargs: object) -> dict[str, str]:
        """只替换读取结果，不改动本机环境文件。"""
        return values

    monkeypatch.setattr(config, "dotenv_values", read_local)
    for mode in ("WECHAT", "other"):
        values["QIHE_MODE"] = mode
        with pytest.raises(RuntimeError):
            Settings.load()
    values["QIHE_MODE"] = "LOCAL"
    values.pop("QIHE_FIELD_KEY")
    with pytest.raises(RuntimeError):
        Settings.load()
    with pytest.raises(ValueError):
        _ = replace(baseline, test_schema="public").database
    with pytest.raises(RuntimeError):
        Runtime(replace(baseline, mode="WECHAT"))


async def test_qualification_changes_preserve_cancellation_and_funds(
    api: Api, runtime: Runtime
) -> None:
    """交付条件变化后购买、支付和履约停用，原单仍能取消，已收款仍可退款和查进度。"""
    buyer = await api.buyer()
    admin = await api.admin()
    sku = await buyer.sku("OTC")
    order = await buyer.order(sku)
    second = await buyer.order(sku)
    await buyer.pay(second["id"])
    # 只调专库日期，模拟过期发生在订单分配后。两笔订单都必须可释放原占用。
    async with runtime.sessions.begin() as session:
        await session.execute(
            update(Batch)
            .where(Batch.sku_id == sku)
            .values(expires_on=now().date() - timedelta(days=1))
        )
    path = "/orders/" + order["id"]
    assert not (await buyer.get(path))["canPay"]
    await buyer.post(path + "/payments", status=409)
    await buyer.post(path + "/cancellations")
    paid = "/orders/" + second["id"]
    assert not (await admin.get("/admin" + paid))["canShip"]
    ticket = await buyer.post(
        paid + "/tickets", {"skuId": sku, "kind": "REFUND", "description": "演示退回"}
    )
    await admin.request(
        "PUT", "/admin/tickets/" + ticket["id"], {"action": "REFUND", "reply": "办理原路退款"}
    )
    assert sorted(await _batches(admin, sku)) == [(1, 0), (39, 0)]
    # 整个商品有两个规格。首个规格过期只能阻断该规格，另一个仍可购买；
    # 再使第二个规格过期才能验证整件商品的可售标志也归零。
    product = (await buyer.get("/products", department="OTC"))["list"][0]
    detail = await buyer.get("/products/" + product["id"])
    expired, other = detail["skus"]
    assert expired["id"] == sku and expired["availableStock"] == 0
    assert product["available"] and other["availableStock"] > 0
    async with runtime.sessions.begin() as session:
        await session.execute(
            update(Batch).where(Batch.sku_id == other["id"]).values(expires_on=now().date())
        )
    assert not (await buyer.get("/products", department="OTC"))["list"][0]["available"]
    await buyer.post(
        "/quotes", {"province": "浙江省", "items": [{"skuId": sku, "quantity": 1}]}, status=409
    )


async def test_only_authorized_snapshots_are_decrypted(api: Api, runtime: Runtime) -> None:
    """数据库保存密文而非客户资料，投诉必须关联原行，登录过期不可继续读取。"""
    buyer = await api.buyer()
    address = await buyer.post("/addresses", {**ADDRESS, "isDefault": True})
    sku = await buyer.sku()
    order = await buyer.order(sku)
    path = "/orders/" + order["id"]
    other = await api.buyer()
    await other.post(path + "/payments", status=404)
    payment = await buyer.post(path + "/payments")
    channel = "/local/payments/" + payment["paymentId"] + "/results"
    await other.post(channel, {"outcome": "SUCCESS"}, status=404)
    await buyer.post(channel, {"outcome": "SUCCESS"})
    await buyer.post(channel, {"outcome": "SUCCESS"}, status=409)
    complaint = {"skuId": sku, "kind": "QUALITY", "description": uuid4().hex}
    await buyer.post(path + "/tickets", {**complaint, "skuId": uuid4().hex}, status=404)
    key = str(uuid4())
    ticket = await buyer.post(path + "/tickets", complaint, rid=key)
    assert (await buyer.post(path + "/tickets", complaint, rid=key))["id"] == ticket["id"]
    async with runtime.sessions.begin() as db:
        saved = await db.scalar(select(Address.address_secret).where(Address.id == address["id"]))
        snapshot = await db.scalar(select(Order.address_secret).where(Order.id == order["id"]))
        message = await db.scalar(
            select(Ticket.description_secret).where(Ticket.id == ticket["id"])
        )
        assert saved and snapshot and saved != snapshot
        assert ADDRESS["phone"] not in saved + snapshot
        assert message and complaint["description"] not in message
        await db.execute(update(Login).values(expires_at=now() - timedelta(seconds=5)))
    await buyer.get(path, status=401)
    await buyer.get("/addresses", status=401)


async def test_settings_versions_and_unavailable_channel(api: Api) -> None:
    """同意图重放返回最新状态，不能撤销后来修改；失败参数不泄露敏感值。"""
    admin = await api.admin()
    original = await admin.get("/admin/settings")
    key = str(uuid4())
    body = {
        "privateEnabled": False,
        "otcEnabled": True,
        "pharmacistOnDuty": False,
        "revision": original["revision"],
    }
    first = await admin.request("PUT", "/admin/settings", body, rid=key)
    await admin.request("PUT", "/admin/settings", body, status=409)
    second = await admin.request(
        "PUT", "/admin/settings", {**body, "revision": first["revision"], "otcEnabled": False}
    )
    assert (await admin.request("PUT", "/admin/settings", body, rid=key)) == second
    await api.with_headers(Authorization="Invalid").get("/cart", status=401)
    await api.post("/sessions", {"mode": "LOCAL", "code": " "}, status=422)
    await api.post(
        "/admin/sessions", {"username": "no-account", "password": uuid4().hex}, status=401
    )
    await api.post(
        "/admin/sessions", {"username": "operator", "password": uuid4().hex * 3}, status=401
    )
    # 微信回调即使带有运营会话，在本机模式也无法作为到账依据。
    response = await admin.client.post("/payments/wechat/callback", headers=admin.headers, json={})
    assert response.status_code == 403 and response.json()["code"] == "FAIL"
    response = await admin.client.post("/payments/wechat/callback", content=b"")
    assert response.status_code == 422
