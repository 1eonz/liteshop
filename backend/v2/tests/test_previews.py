"""本店短时装修预览。只用本机隔离身份，验证失效链与密文存储。"""

from datetime import datetime, timedelta
from uuid import uuid4

from sqlalchemy import update

from qihe.models.previews import StorePreview
from qihe.repositories.base import now
from qihe.services.context import Runtime
from tests.client import Api
from tests.employees import employee
from tests.test_store_pages import CREATE, LAYOUT, PATH

ISSUE = "/admin/store-previews"
OPEN = "/store-previews"
REQUEST = {"pageId": 2, "revision": 2}


async def test_issue_and_revocation(api: Api, runtime: Runtime) -> None:
    """签发与撤销均可重放。公开读取不带草稿名、操作员或额外业务资料。"""
    owner = await api.admin()
    other = await api.admin("songyu")
    staff = await employee(api, owner, "WAREHOUSE")
    await owner.request("PUT", PATH, CREATE)
    await staff.post(ISSUE, REQUEST, status=403)
    rid = str(uuid4())
    start = now()
    grant = await owner.post(ISSUE, REQUEST, rid=rid)
    assert start < datetime.fromisoformat(grant["expiresAt"]) <= now() + timedelta(minutes=5)
    assert grant == await owner.post(ISSUE, REQUEST, rid=rid)
    assert len(grant["code"]) == 32
    async with runtime.sessions() as db:
        row = await db.get(StorePreview, grant["id"])
        assert row and grant["code"] not in (row.code_secret, row.code_digest)
    body = {"code": grant["code"]}
    assert await api.post(OPEN, body) == {
        **REQUEST,
        "components": LAYOUT,
        "previewExpiresAt": grant["expiresAt"],
    }
    assert (await api.get("/shop"))["home"] is None
    await api.with_headers(**{"X-Shop-Code": "songyu"}).post(OPEN, body, status=404)
    revoke = ISSUE + "/" + grant["id"]
    await other.request("DELETE", revoke, status=404)
    key = str(uuid4())
    for _ in range(2):
        assert (await owner.request("DELETE", revoke, rid=key))["ok"]
    await api.post(OPEN, body, status=404)
    await owner.post(ISSUE, REQUEST, rid=rid, status=404)
    assert grant["code"] not in str(await owner.get("/admin/audit-logs"))


async def test_draft_expiry_and_signout(api: Api, runtime: Runtime) -> None:
    """装修修订变更、服务端到期及原账号登出，都必须阻止旧码再次打开。"""
    owner = await api.admin()
    await owner.request("PUT", PATH, CREATE)
    first = await owner.post(ISSUE, REQUEST)
    await owner.request("PUT", PATH, {**CREATE, **REQUEST, "action": "SAVE", "name": "修订测试"})
    await api.post(OPEN, {"code": first["code"]}, status=404)
    await owner.post(ISSUE, REQUEST, status=404)
    latest = {**REQUEST, "revision": 3}
    second = await owner.post(ISSUE, latest)
    async with runtime.sessions.begin() as db:
        await db.execute(
            update(StorePreview)
            .where(StorePreview.id == second["id"])
            .values(expires_at=now() - timedelta(seconds=1))
        )
    await api.post(OPEN, {"code": second["code"]}, status=404)
    third = await owner.post(ISSUE, latest)
    await owner.request("DELETE", "/sessions/current")
    await api.post(OPEN, {"code": third["code"]}, status=404)
