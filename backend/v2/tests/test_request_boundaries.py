"""补充账号、地址和购物车失效场景，以及 API 在依赖故障后的响应边界。"""

import asyncio
from dataclasses import replace
from uuid import uuid4

import httpx
import pytest
from redis.exceptions import RedisError
from sqlalchemy import update
from sqlalchemy.exc import IntegrityError
from structlog.testing import capture_logs

from qihe.core.config import Settings
from qihe.core.errors import ApiError
from qihe.models.catalog import Batch, Product
from qihe.models.identity import Account
from qihe.repositories import identity as repository
from qihe.schemas.checkout import OrderCreate
from qihe.services import identity, orders
from qihe.services.context import Runtime, unit
from qihe.services.runtime import open_runtime
from tests.client import ADDRESS, Api
from tests.offline import OfflineChannel, offline_app
from tests.test_catalog import change
from tests.test_wechat_protocol import keys


async def test_private_response_headers(api: Api) -> None:
    """业务成功、权限拒绝、预检及 Host 拦截均使用相同策略，获准来源仍能读取业务错误。"""
    origin = "http://127.0.0.1:4180"
    preflight = {"Origin": origin, "Access-Control-Request-Method": "GET"}
    allowed = await api.client.options("/products", headers=preflight)
    denied = await api.client.get("/admin/orders", headers={"Origin": origin})
    assert allowed.headers["Access-Control-Allow-Origin"] == origin
    assert denied.headers["Access-Control-Allow-Origin"] == origin
    assert denied.headers["X-Request-Id"] == denied.json()["requestId"]
    rejected = await api.client.options(
        "/products", headers={**preflight, "Origin": "https://invalid.example"}
    )
    assert "Access-Control-Allow-Origin" not in rejected.headers
    for response, status in (
        (allowed, 200),
        (denied, 401),
        (rejected, 403),
        (await api.client.get("/products", headers={"Host": "invalid.example"}), 400),
        (await api.client.get("/products"), 200),
        (await api.client.get("/missing"), 404),
    ):
        assert response.status_code == status
        assert response.headers.get_list("Cache-Control") == ["private, no-store"]
        assert response.headers.get_list("X-Content-Type-Options") == ["nosniff"]
        assert response.headers.get_list("Referrer-Policy") == ["no-referrer"]


async def test_redacted_request_log(api: Api) -> None:
    """模拟查询与表单校验失败，只允许追踪号及操作名进入业务日志，不记录参数、原文或令牌。"""
    marker = uuid4().hex
    with capture_logs() as records:
        await api.get("/products", q=marker, knownImages="img_" + marker)
        error = await api.post("/sessions", {"mode": "LOCAL", "code": marker * 20}, status=422)
        await api.with_headers(Authorization="Bearer " + marker).get("/shop", status=401)
    events = [row for row in records if row.get("event") == "http_request"]
    assert [row["status"] for row in events] == [200, 422, 401]
    assert events[0]["action"] == "listProducts"
    assert events[1]["request_id"] == error["requestId"]
    assert marker not in str(records) and marker not in str(error)


async def test_age_scope_and_stale_replay(api: Api) -> None:
    """运营会话不能使用或绑定游客声明，买家首次使用仍能绑定。门店核准版本变化后重放不续期。"""
    admin = await api.admin()
    rid = str(uuid4())
    body = {"confirmed": True}
    first = await api.post("/age-confirmations", body, rid=rid)
    assert first == await api.post("/age-confirmations", body, rid=rid)
    token = {"X-Age-Pass": first["agePass"]}
    await admin.post("/age-confirmations", body, status=403)
    assert (await admin.with_headers(**token).get("/products", department="PRIVATE"))["total"] == 0
    buyer = await api.buyer()
    assert (await buyer.with_headers(**token).get("/products", department="PRIVATE"))["total"] == 2
    await change(admin, True, True)
    await api.post("/age-confirmations", body, rid=rid, status=409)


async def test_address_and_cart_retry_after_changes(api: Api, runtime: Runtime) -> None:
    """地址仅含空白时拒绝；删除重试不能重复执行，限购和余量收紧及时反映到购物车。"""
    buyer = await api.buyer()
    body = {**ADDRESS, "isDefault": False}
    await buyer.post("/addresses", {**body, "detail": "　 "}, status=422)
    rid = str(uuid4())
    first = await buyer.post("/addresses", body, rid=rid)
    assert await buyer.post("/addresses", body, rid=rid) == first
    deletion = str(uuid4())
    for _ in range(2):
        assert (await buyer.request("DELETE", "/addresses/" + first["id"], rid=deletion))["ok"]
    product = (await buyer.get("/products", department="DAILY"))["list"][0]
    sku = await buyer.sku()
    item = {"mode": "SET", "quantity": 2}
    path = "/cart/items/" + sku
    await buyer.request("PUT", "/cart/items/unknown", item, status=404)
    await buyer.request("DELETE", "/cart/items/unknown", status=404)
    await buyer.request("PUT", path, item)
    async with runtime.sessions.begin() as db:
        await db.execute(update(Product).where(Product.id == product["id"]).values(max_per_order=1))
    assert "可购数量" in (await buyer.get("/cart"))["items"][0]["blockedReason"]
    async with runtime.sessions.begin() as db:
        await db.execute(update(Batch).where(Batch.sku_id == sku).values(recalled=True))
    assert "库存不足" in (await buyer.get("/cart"))["items"][0]["blockedReason"]
    key = str(uuid4())
    for _ in range(2):
        assert not (await buyer.request("DELETE", path, rid=key))["items"]


async def test_disabled_runtime_and_channel_lifecycle(
    api: Api, settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    """禁用模式拦截下单；显式微信配置在离线初始化时创建并释放 SDK，绝不发出网络请求。"""
    buyer = await api.buyer()
    body = OrderCreate.model_validate(
        await buyer.draft([{"skuId": await buyer.sku(), "quantity": 1}])
    )
    async with open_runtime(replace(settings, mode="DISABLED")) as disabled:
        async with unit(disabled, "qihe", uuid4()) as work:
            with pytest.raises(ApiError) as error:
                await orders.create(work, body)
            assert error.value.status == 409
            with pytest.raises(ApiError):
                _ = work.channel
            with pytest.raises(ApiError):
                await identity.logout(work)
            with pytest.raises(ApiError):
                await work.authorize(uuid4().hex, False)

    # 用临时生成的公钥和测试库配置，仅检查通道生命周期及其与演示店的互斥。
    async def reject_network(*args: object, **kwargs: object) -> None:
        """仅允许 SDK 初始化，拦截任何意外的自动联网请求。"""
        raise AssertionError("测试不允许访问外部网络")

    monkeypatch.setattr(httpx.AsyncHTTPTransport, "handle_async_request", reject_network)
    config = replace(settings, mode="WECHAT", values={**settings.values, **keys().settings.values})
    async with open_runtime(config) as runtime:
        assert runtime.channel is not None
        with pytest.raises(ApiError) as error:
            async with unit(runtime, "qihe", uuid4()):
                pytest.fail("演示店不可接入微信渠道")
        assert error.value.status == 403


async def test_request_failures_are_redacted(
    api: Api, runtime: Runtime, monkeypatch: pytest.MonkeyPatch
) -> None:
    """请求头歧义、账户停用、入口限流及依赖错误均应有明确状态，不回显内部异常内容。"""
    duplicate = await api.client.get(
        "/shop", headers=[("X-Shop-Code", "qihe"), ("X-Shop-Code", "songyu")]
    )
    assert duplicate.status_code == 422
    await api.post("/sessions", {"mode": "LOCAL", "code": "sample"}, rid=uuid4().hex, status=422)
    assert (
        await api.client.post(
            "/payments/wechat/callback", content=b"", headers={"content-type": "application/json"}
        )
    ).status_code == 422
    code = uuid4().hex
    await api.buyer(code)
    async with runtime.sessions.begin() as db:
        await db.execute(update(Account).where(Account.role == "BUYER").values(active=False))
    await api.post("/sessions", {"mode": "LOCAL", "code": code}, status=401)
    await runtime.cache.set(runtime.config.prefix + "login:qihe:login", 120, ex=60)
    await api.post("/sessions", {"mode": "LOCAL", "code": uuid4().hex}, status=429)
    marker = uuid4().hex
    failure: Exception

    async def broken(*args: object, **kwargs: object) -> None:
        """模拟仓储冲突、缓存不可用和未知异常，校验错误分类及脱敏。"""
        raise failure

    monkeypatch.setattr(repository, "store", broken)
    for error, expected in (
        (IntegrityError(marker, {}, ValueError(marker)), 409),
        (RedisError(marker), 503),
        (ValueError(marker), 500),
    ):
        failure = error
        response = await api.get("/shop", status=expected)
        assert marker not in str(response)


async def test_recheck_age_after_channel_wait(settings: Settings) -> None:
    """预支付等待时店铺调整核准版本，旧声明失效后禁止签发；重新声明后仍可查原单。"""
    channel = OfflineChannel()
    async with offline_app(settings, channel) as (api, _):
        buyer = await (await api.buyer(mode="WECHAT")).adult()
        admin = await api.admin()
        order = await buyer.order(await buyer.sku("PRIVATE"))
        path = "/orders/" + order["id"]
        channel.release.clear()
        pending = asyncio.create_task(buyer.post(path + "/payments", status=409))
        try:
            await asyncio.wait_for(channel.entered.wait(), 3)
            await change(admin, True, True)
        finally:
            channel.release.set()
        await pending
        assert not (await buyer.get(path))["groups"]
        refreshed = await buyer.adult()
        assert (await refreshed.post(path + "/payment-checks"))["canPay"]
        assert len(channel.prepayments) == 1


async def test_expired_lease_does_not_reverse_commit(runtime: Runtime) -> None:
    """提交前租约失效时，清理旧租约的异常不能撤销已提交的事实或释放另一个进程的新租约。"""
    resource = uuid4().hex
    key = f"{runtime.config.prefix}channel:qihe:payment:{resource}"
    async with unit(runtime, "qihe", uuid4()) as work:
        await work.reserve_channel("payment", resource)
        await runtime.cache.set(key, "next-owner", ex=10)
        await work.audit("paymentConfirmed", resource)
    assert await runtime.cache.get(key) == "next-owner"
    async with runtime.sessions() as db:
        records, _ = await repository.audit_log(db, "qihe", 0, 1)
        assert records[0].resource == resource
