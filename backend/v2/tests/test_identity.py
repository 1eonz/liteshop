"""跨店、跨角色、会话失效、隐私和地址簿的 HTTP 契约回归。"""

import asyncio
from uuid import uuid4

import pytest

from qihe.services.context import Runtime
from tests.client import ADDRESS, Api


async def test_session_scope_replay_and_logout(api: Api) -> None:
    """同一身份登录重试复用会话；角色来自服务端，注销后原凭据和原登录请求均不可复用。"""
    code, rid = uuid4().hex, str(uuid4())
    one, two = await asyncio.gather(api.buyer(code, rid=rid), api.buyer(code, rid=rid))
    assert one.headers == two.headers
    await api.post("/sessions", {"mode": "LOCAL", "code": uuid4().hex}, status=409, rid=rid)
    await api.post("/sessions", {"mode": "WECHAT", "code": uuid4().hex}, status=403)
    await api.get("/cart", status=401)
    await one.get("/admin/settings", status=403)
    await one.with_headers(**{"X-Shop-Code": "songyu"}).get("/orders", status=401)
    await api.with_headers(**{"X-Shop-Code": "other"}).get("/shop", status=404)
    admin = await api.admin()
    await admin.get("/cart", status=403)
    await admin.with_headers(**{"X-Shop-Code": "songyu"}).get("/admin/products", status=401)
    second = await api.admin("songyu")
    assert (await second.get("/admin/settings"))["code"] == "songyu"
    marker = str(uuid4())
    for _ in range(2):
        assert (await one.request("DELETE", "/sessions/current", rid=marker))["ok"]
    await one.get("/orders", status=401)
    await api.post("/sessions", {"mode": "LOCAL", "code": code}, status=401, rid=rid)
    await one.request("DELETE", "/sessions/current", status=401)
    await admin.request("DELETE", "/sessions/current")
    await admin.get("/admin/settings", status=401)


async def test_guest_pass_bound_to_session_and_redaction(api: Api, runtime: Runtime) -> None:
    """游客先浏览再登录，首次使用绑定会话；失效后写入重放不能偷回受限明细。"""
    guest = await api.adult()
    item = (await guest.get("/products", department="PRIVATE"))["list"][0]
    assert (await api.get("/products", q=item["title"]))["total"] == 0
    await api.get("/products/" + item["id"], status=404)
    assert (
        await guest.with_headers(**{"X-Shop-Code": "songyu"}).get("/products", department="PRIVATE")
    )["total"] == 0
    buyer = await guest.buyer()
    sku = await buyer.sku("PRIVATE")
    other = await guest.buyer()
    assert (await other.get("/products", department="PRIVATE"))["total"] == 0
    path = "/cart/items/" + sku
    rid = str(uuid4())
    body = {"mode": "ADD", "quantity": 1}
    await buyer.request("PUT", path, body, rid=rid)
    quote_id = str(uuid4())
    quote_body = {"province": "浙江", "items": [{"skuId": sku, "quantity": 1}]}
    await buyer.post("/quotes", quote_body, rid=quote_id)
    # 只清理本轮测试的短时声明，模拟 Redis 凭据到期；不冲刷其他环境。
    keys = [key async for key in runtime.cache.scan_iter(match=runtime.config.prefix + "age:*")]
    assert len(keys) == 1
    await runtime.cache.delete(*keys)
    await buyer.post("/quotes", quote_body, rid=quote_id, status=404)
    line = (await buyer.request("PUT", path, body, rid=rid))["items"][0]
    assert line["quantity"] == 1 and line["skuId"] == sku and line["blockedReason"]
    assert all(
        not line[k]
        for k in ("productId", "title", "skuLabel", "imageKey", "priceCents", "availableStock")
    )
    assert (await buyer.request("DELETE", path))["items"] == []


async def test_address_owner_default_and_snapshot(api: Api) -> None:
    """仅手工保存的数据可查，后续编辑与删除不能改写订单配送快照。"""
    buyer = await api.buyer()
    other = await api.buyer()
    first = await buyer.post("/addresses", {**ADDRESS, "isDefault": True})
    second = await buyer.post("/addresses", {**ADDRESS, "name": "另一位", "isDefault": True})
    rows = (await buyer.get("/addresses"))["items"]
    assert [row["isDefault"] for row in rows] == [True, False]
    assert rows[0]["id"] == second["id"]
    path = "/addresses/" + first["id"]
    await other.request("DELETE", path, status=404)
    assert (await other.get("/addresses"))["items"] == []
    order = await buyer.order(await buyer.sku())
    body = {**ADDRESS, "detail": "另一个演示地点", "isDefault": True}
    rid = str(uuid4())
    await buyer.request("PUT", path, body, rid=rid)
    await buyer.request("DELETE", path)
    await buyer.request("PUT", path, body, rid=rid, status=404)
    await other.get("/orders/" + order["id"], status=404)
    await (await api.admin("songyu")).get("/admin/orders/" + order["id"], status=404)
    await buyer.pay(order["id"])
    admin = await api.admin()
    assert (await admin.get("/admin/orders/" + order["id"]))["deliveryAddress"] == ADDRESS
    await buyer.post("/addresses", {**ADDRESS, "phone": "123", "isDefault": False}, status=422)


async def test_http_validation_origin_and_log_redaction(
    api: Api, capfd: pytest.CaptureFixture[str]
) -> None:
    """不合法输入、拒绝凭据、搜索词和收件资料不能出现在错误或访问日志。"""
    marker = uuid4().hex
    await api.get("/products", size=101, status=422)
    await api.get("/products", page=0, status=422)
    await api.get("/products", q=marker)
    await api.with_headers(Origin="https://invalid.example").get("/shop", status=403)
    ok = await api.client.get("/shop", headers={"Origin": "http://127.0.0.1:4180"})
    assert ok.headers["access-control-allow-origin"] == "http://127.0.0.1:4180"
    missing = await api.client.post("/sessions", json={"mode": "LOCAL", "code": marker})
    assert missing.status_code == 422 and marker not in missing.text
    await api.post("/sessions", {"mode": "LOCAL", "code": marker}, rid="bad", status=422)
    await api.post("/admin/sessions", {"username": "operator", "password": marker}, status=401)
    for invalid in (False, 1, "true", None):
        await api.post("/age-confirmations", {"confirmed": invalid}, status=422)
    await api.post("/sessions", {"mode": "LOCAL", "code": marker, "role": "ADMIN"}, status=422)
    buyer = await api.buyer(marker)
    await buyer.post("/addresses", {**ADDRESS, "isDefault": False})
    output = capfd.readouterr()
    assert marker not in output.out + output.err
    assert ADDRESS["phone"] not in output.out + output.err
    assert buyer.headers["Authorization"].split(" ")[1] not in output.out + output.err
