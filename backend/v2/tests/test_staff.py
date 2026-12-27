"""从没有任何店铺的真实本机测试库开始，检查开店、人员撤权和资质公示。"""

import asyncio
from dataclasses import replace
from datetime import timedelta
from uuid import uuid4

import httpx
import pytest
from sqlalchemy import select, update

from qihe.core.publication import approved
from qihe.main import create_app
from qihe.models.identity import Account, Store
from qihe.repositories.base import now
from qihe.services.context import Runtime
from qihe.services.provision import open_shop
from tests.client import Api
from tests.employees import login_member
from tools.testing import new_sandbox


async def test_empty_open_and_binding() -> None:
    """迁移不灌演示数据，两店同用户名互不通用。开店冲突、错误渠道和短口令均不得覆盖原账号。"""
    cfg = await new_sandbox(with_samples=False)
    password = uuid4().hex
    for code, secret in (("first", password), ("other", uuid4().hex)):
        await open_shop(cfg, code, "空门店", "master", secret)
    with pytest.raises(ValueError):
        await open_shop(cfg, "first", "重复门店", "master", uuid4().hex)
    for code, secret in (("错误编号", password), ("bad", uuid4().hex[:8]), ("bad", "店" * 25)):
        with pytest.raises(ValueError):
            await open_shop(cfg, code, "门店", "master", secret)
    with pytest.raises(ValueError):
        await open_shop(
            replace(
                cfg,
                mode="WECHAT",
                values={**cfg.values, "WX_APP_ID": "offline", "WX_MERCHANT_ID": "synthetic"},
            ),
            "wrong",
            "错配",
            "master",
            password,
        )
    app = create_app(cfg, background=False)
    async with app.router.lifespan_context(app):
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://127.0.0.1:8110/api/v2"
        ) as client:
            api = Api(client, cfg).with_headers(**{"X-Shop-Code": "first"})
            assert (await client.get("http://127.0.0.1:8110/ready")).json() == {"status": "ready"}
            assert not (await api.get("/products"))["list"]
            shop = await api.get("/shop")
            assert not any(
                shop[k]
                for k in (
                    "privateEnabled",
                    "otcEnabled",
                    "pharmacistOnDuty",
                    "qualification",
                    "customerPhone",
                )
            )
            owner = await login_member(api, "master", password)
            assert (await owner.get("/admin/access"))["position"] == "OWNER"
            assert (await owner.get("/admin/staff"))["total"] == 1
            assert not (await owner.get("/admin/settings"))["otcAllowed"]
            profile = await owner.get("/admin/profile")
            assert profile["qualification"] == profile["customerPhone"] == profile["evidence"] == ""
            await owner.request(
                "PUT",
                "/admin/settings",
                {
                    "privateEnabled": True,
                    "otcEnabled": False,
                    "pharmacistOnDuty": False,
                    "revision": 1,
                },
                status=403,
            )
            await owner.with_headers(**{"X-Shop-Code": "other"}).get("/admin/access", status=401)
            await api.with_headers(**{"X-Shop-Code": "other"}).post(
                "/admin/sessions", {"username": "master", "password": password}, status=401
            )
            async with app.state.runtime.sessions() as db:
                assert list(await db.scalars(select(Account.role))) == ["ADMIN", "ADMIN"]


async def test_staff_revoke_and_replay(api: Api) -> None:
    """并发新建只落一人。旧登录在降权、停用、恢复或改密后始终失效。"""
    owner = await api.admin()
    staff_path = "/admin/staff"
    password = uuid4().hex
    body = {"username": "testman", "password": password, "position": "MANAGER"}
    rid = str(uuid4())
    first, second = await asyncio.gather(*[owner.post(staff_path, body, rid=rid) for _ in range(2)])
    assert first == second
    await owner.post(staff_path, body, status=409)
    await owner.post(staff_path, {**body, "position": "OWNER"}, status=422)
    await owner.post(staff_path, {**body, "password": "店" * 25}, status=422)
    manager = await login_member(api, "testman", password)
    again = await login_member(api, "testman", password)
    await manager.get("/admin/profile", status=403)
    await manager.get(staff_path, status=403)
    await manager.get("/admin/summary")
    path = staff_path + "/" + first["id"]
    change = {"position": "CATALOG", "revision": 1, "active": True}
    office = (await owner.get(staff_path))["list"][0]
    await owner.request("PUT", staff_path + "/" + office["id"], change, status=403)
    await (await api.admin("songyu")).request("PUT", path, change, status=404)

    # 两个不同意图同时修改同一版本，只有第一个提交成功。
    async def submit() -> int:
        """仅采集结果码，测试日志不携带敏感字段。"""
        response = await owner.client.put(
            path, headers={**owner.headers, "X-Request-Id": str(uuid4())}, json=change
        )
        return response.status_code

    assert sorted(await asyncio.gather(submit(), submit())) == [200, 409]
    for old in (manager, again):
        await old.get("/admin/access", status=401)
    catalog = await login_member(api, "testman", password)
    await catalog.get("/admin/summary", status=403)
    await catalog.get("/admin/products")
    await owner.request("PUT", path, {**change, "revision": 2, "active": False})
    await api.post(
        "/admin/sessions", body={k: body[k] for k in ("username", "password")}, status=401
    )
    reset = uuid4().hex
    await owner.request("PUT", path, {**change, "revision": 3, "password": reset})
    await catalog.get("/admin/access", status=401)
    member = await login_member(api, "testman", reset)
    new_secret = uuid4().hex
    action = {"currentPassword": reset, "newPassword": new_secret}
    await member.request(
        "PUT", "/admin/password", {**action, "currentPassword": password}, status=422
    )
    assert (await member.request("PUT", "/admin/password", action))["ok"]
    await member.get("/admin/access", status=401)
    await login_member(api, "testman", new_secret)
    logs = await owner.get("/admin/audit-logs")
    assert all(secret not in str(logs) for secret in (password, reset, new_secret))
    assert any(row["operator"] == "testman" and row["change"] for row in logs["list"])


async def test_profile_terms_and_hidden_data(api: Api, runtime: Runtime) -> None:
    """分项和总期限同时检查，档案改动后只允许重新开通；自然到期无需等待版本变更。"""
    owner = await api.admin()
    old = await api.adult()
    expiry = (now() + timedelta(days=30)).isoformat()
    short = (now() + timedelta(days=10)).isoformat()
    data = {
        "revision": 1,
        "name": "受测店铺",
        "customerPhone": "400-000-0000",
        "qualification": "本机测试",
        "pharmacyNotice": "本机服务",
        "privateAllowed": True,
        "otcAllowed": True,
        "licensedUntil": expiry,
        "privateUntil": short,
        "otcUntil": expiry,
        "evidence": "TEST-01",
    }
    for patch in (
        {"customerPhone": "-*---"},
        {"qualification": "  "},
        {"privateUntil": None},
        {"otcUntil": None},
        {"pharmacyNotice": "<a>"},
    ):
        await owner.request("PUT", "/admin/profile", {**data, **patch}, status=422)
    await owner.request("PUT", "/admin/profile", data)
    await owner.request("PUT", "/admin/profile", data, status=409)
    current = await owner.get("/admin/settings")
    assert not current["privateEnabled"] and not current["pharmacistOnDuty"]
    await owner.request(
        "PUT",
        "/admin/settings",
        {"privateEnabled": True, "otcEnabled": True, "pharmacistOnDuty": True, "revision": 2},
    )
    assert (await old.get("/products", department="PRIVATE"))["total"] == 0
    assert (await (await api.adult()).get("/products", department="PRIVATE"))["total"] == 2
    async with runtime.sessions.begin() as db:
        await db.execute(
            update(Store)
            .where(Store.code == "qihe")
            .values(private_until=now() - timedelta(seconds=1))
        )
    public = await api.get("/shop")
    assert not public["privateEnabled"] and public["otcEnabled"] and public["revision"] == 3
    assert "evidence" not in public and public["privateUntil"] is None


def test_artwork_validation() -> None:
    """实物素材必须全局唯一、非演示键，拒绝网址或未声明类目。"""
    assert approved('{"shop":{"OTC":["approved-otc"]}}')["shop"]["OTC"] == frozenset(
        {"approved-otc"}
    )
    for raw in (
        "[]",
        '{"shop":{"DAILY":["towel"]}}',
        '{"shop":{"RX":[]}}',
        '{"x":{"OTC":["same","same"]}}',
        '{"shop":{"DAILY":["https://example.org"]}}',
    ):
        with pytest.raises(RuntimeError):
            approved(raw)
