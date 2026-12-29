"""在独立测试库走真实 HTTP 接口，覆盖首页装修授权、版本竞争、发布及错误恢复。"""

import asyncio
from uuid import uuid4

from qihe.models.store_pages import StorePages
from qihe.services.context import Runtime
from tests.client import Api, Json
from tests.employees import employee
from tests.test_artwork import ROUTE, photo

PATH = "/admin/store-pages"
EMPTY = {"revision": 1, "pages": [], "published": None, "previous": None}

# 模拟客户端依次插入五种区块。以下布局只含预置资源的编号和枚举，不嵌入实际商品。
STYLE = {"version": 1, "preset": "PLAIN"}
SEARCH = {**STYLE, "id": 1, "type": "SEARCH", "hint": "PRODUCT"}
SLIDES = [{"art": "RITUAL", "target": "DAILY"}, {"art": "HEALTH", "target": "GUIDE"}]
CAROUSEL = {**STYLE, "id": 2, "type": "CAROUSEL", "slides": SLIDES, "intervalMs": 3000}
GRID = {**STYLE, "id": 3, "type": "PRODUCT_GRID", "source": "FEATURED", "count": 4, "columns": 2}
AD = {**STYLE, "id": 4, "type": "IMAGE_AD", "banner": {"art": "CARE", "target": "CATALOG"}}
SPACER = {**STYLE, "id": 5, "type": "SPACER", "preset": "TINT", "size": "MEDIUM"}
LAYOUT = [SEARCH, CAROUSEL, GRID, AD, SPACER]
CREATE: Json = {"revision": 1, "action": "CREATE", "name": "  内部草稿  ", "components": LAYOUT}


async def test_public_artwork_layout(api: Api) -> None:
    """上传图须本店日用品归属，旧草稿与上一版均应保护引用。"""
    owner = await api.admin()
    other = await api.admin("songyu")
    upload = await owner.post(ROUTE, photo())
    ad = {**STYLE, "id": 6, "type": "ARTWORK_AD", "imageKey": upload["imageKey"], "target": "GUIDE"}
    for bad in (
        await other.post(ROUTE, photo()),
        await owner.post(ROUTE, {**photo(), "department": "PRIVATE"}),
    ):
        await owner.request(
            "PUT", PATH, {**CREATE, "components": [{**ad, "imageKey": bad["imageKey"]}]}, status=422
        )
    blocks = [
        *LAYOUT,
        ad,
        {**STYLE, "id": 7, "type": "CATEGORY_NAV", "columns": 4},
        {**STYLE, "id": 8, "type": "PRODUCT_ROW", "count": 4, "source": "DAILY"},
        {**STYLE, "id": 9, "type": "NOTICE", "text": "门店公告"},
        {
            **STYLE,
            "id": 10,
            "type": "RICH_TEXT",
            "text": "退换说明",
            "align": "LEFT",
            "emphasis": False,
        },
        {**STYLE, "id": 11, "type": "COUPONS"},
    ]
    target = ROUTE + "/" + upload["imageKey"]
    state = await owner.request("PUT", PATH, {**CREATE, "components": blocks})
    assert "imageData" not in str(state) and (await api.get("/shop"))["home"] is None
    await owner.request("DELETE", target, status=409)
    state = await owner.request("PUT", PATH, {"action": "PUBLISH", "pageId": 2, "revision": 2})
    assert "imageData" not in str(state)
    assert (await api.get("/shop"))["home"] == {
        "pageId": 2,
        "revision": 3,
        "components": blocks,
        "artworks": [upload],
    }
    await owner.request("PUT", PATH, {**CREATE, "action": "SAVE", "revision": 3, "pageId": 2})
    await owner.request("DELETE", target, status=409)
    await owner.request("PUT", PATH, {"action": "WITHDRAW", "revision": 4})
    await owner.request("DELETE", target, status=409)
    await owner.request("PUT", PATH, {"action": "DELETE", "revision": 5, "pageId": 2})
    assert (await owner.request("DELETE", target))["ok"]


async def test_extended_layout_limits(api: Api) -> None:
    """图片、商品与导航分别限制数量。纯文本拒绝外站引导、控制符、空白与 HTML。"""
    owner = await api.admin()
    limits: list[tuple[str, Json, int]] = [
        ("PRODUCT_ROW", {"count": 2, "source": "FEATURED"}, 4),
        ("COUPONS", {}, 2),
        ("CATEGORY_NAV", {"columns": 2}, 2),
        ("ARTWORK_AD", {"imageKey": "img_" + "a" * 32, "target": "DAILY"}, 4),
    ]
    for kind, extra, count in limits:
        items = [{**STYLE, "id": i + 1, "type": kind, **extra} for i in range(count)]
        await owner.request("PUT", PATH, {**CREATE, "components": items}, status=422)
    for invalid in ("<b>公开</b>", "https://example.org", "前往example.com", "   ", "含有\n控制符"):
        block = {**STYLE, "type": "NOTICE", "id": 1, "text": invalid}
        await owner.request("PUT", PATH, {**CREATE, "components": [block]}, status=422)
    assert await owner.get(PATH) == EMPTY


async def test_store_page_access_and_concurrency(api: Api, runtime: Runtime) -> None:
    """同店两人争用同一版本只有一次成功。重发同一请求不另建草稿或留重复审计。"""
    owner = await api.admin()
    manager = await employee(api, owner, "MANAGER")
    catalog = await employee(api, owner, "CATALOG")
    wrong_shop = owner.with_headers(**{"X-Shop-Code": "songyu"})
    other = await api.admin("songyu")
    for client, status in ((api, 401), (await api.buyer(), 403), (catalog, 403), (wrong_shop, 401)):
        await client.get(PATH, status=status)
        await client.request("PUT", PATH, CREATE, status=status)

    assert await manager.get(PATH) == EMPTY
    assert (await api.get("/shop"))["home"] is None
    async with runtime.sessions() as db:
        assert await db.get(StorePages, "qihe") is None

    rid = str(uuid4())
    first, duplicate = await asyncio.gather(
        manager.request("PUT", PATH, CREATE, rid=rid),
        manager.request("PUT", PATH, CREATE, rid=rid),
    )
    page = {"pageId": 2, "name": "内部草稿", "components": LAYOUT}
    assert first == duplicate == {**EMPTY, "revision": 2, "pages": [page]}
    assert await owner.get(PATH) == first
    assert (await api.get("/shop"))["home"] is None
    await manager.request("PUT", PATH, {**CREATE, "revision": 2}, rid=rid, status=409)
    await owner.request("PUT", PATH, CREATE, status=409)

    async def publish(actor: Api) -> int:
        """并发结果顺序不固定，只核对状态码。快照和审计在事务结束后从接口重读。"""
        response = await actor.client.put(
            PATH,
            headers={**actor.headers, "X-Request-Id": str(uuid4())},
            json={"action": "PUBLISH", "pageId": 2, "revision": 2},
        )
        return response.status_code

    assert sorted(await asyncio.gather(publish(owner), publish(manager))) == [200, 409]
    # 网络延迟后的首次意图重试应读取最新进度，不能把已经发布的界面退回草稿。
    state = await manager.request("PUT", PATH, CREATE, rid=rid)
    assert state["revision"] == 3 and state["published"]["components"] == LAYOUT
    assert await other.get(PATH) == EMPTY
    assert (await other.get("/shop"))["home"] is None
    logs = (await owner.get("/admin/audit-logs"))["list"]
    edits = [row for row in logs if row["action"] == "updateStorePages"]
    assert len(edits) == 2 and "内部草稿" not in str(edits)


async def test_store_page_publication_and_restore(api: Api) -> None:
    """两份方案来回切换，保存、恢复和删除分别验证草稿、线上及上一版的内容。"""
    owner = await api.admin()
    initial = await api.get("/shop")
    await owner.request("PUT", PATH, {"action": "RESTORE", "revision": 1}, status=409)
    await owner.request("PUT", PATH, {"action": "WITHDRAW", "revision": 1}, status=409)
    await owner.request("PUT", PATH, CREATE)
    publish = {"action": "PUBLISH", "pageId": 2, "revision": 2}
    await owner.request("PUT", PATH, {**publish, "pageId": 99}, status=404)
    first = await owner.request("PUT", PATH, publish)
    home = {"pageId": 2, "revision": 3, "components": LAYOUT}
    # 整份对客响应逐字段不变，除 home 外不得附带草稿、内部名称或影响门店开关与修订号。
    assert await api.get("/shop") == {**initial, "home": home}
    assert (await owner.get("/admin/settings"))["home"] == home
    assert first["published"] == home and first["previous"] is None
    delete = {"action": "DELETE", "pageId": 2, "revision": 3}
    await owner.request("PUT", PATH, delete, status=409)
    edit = {"action": "SAVE", "pageId": 2, "revision": 3, "name": "新稿", "components": [AD]}
    draft = await owner.request("PUT", PATH, edit)
    assert draft["pages"][0]["components"] == [AD]
    assert (await api.get("/shop"))["home"] == home

    second = await owner.request("PUT", PATH, {**publish, "revision": 4})
    assert second["previous"] == home and second["published"]["components"] == [AD]
    restore = {"action": "RESTORE", "revision": 5}
    restored = await owner.request("PUT", PATH, restore)
    assert restored["previous"] == second["published"]
    assert restored["pages"] == draft["pages"]
    assert (await api.get("/shop"))["home"] == {**home, "revision": 6}

    # 切到另一页面再删除旧稿，防止被删页面借回退动作重新出现。
    await owner.request("PUT", PATH, {**CREATE, "revision": 6, "components": [GRID]})
    await owner.request("PUT", PATH, {**publish, "pageId": 7, "revision": 7})
    removed = await owner.request("PUT", PATH, {**delete, "revision": 8})
    assert removed["previous"] is None and removed["published"]["pageId"] == 7
    await owner.request("PUT", PATH, {**restore, "revision": 9}, status=409)
    withdrawn = await owner.request("PUT", PATH, {"action": "WITHDRAW", "revision": 9})
    assert withdrawn["previous"] == removed["published"] and withdrawn["published"] is None
    assert await api.get("/shop") == initial
    again = await owner.request("PUT", PATH, {**restore, "revision": 10})
    assert again["previous"] is None
    assert (await api.get("/shop"))["home"] == {"pageId": 7, "revision": 11, "components": [GRID]}


async def test_store_page_validation_and_limits(api: Api) -> None:
    """不接收自由链接、交易参数、未知版本、重复或超量组件。校验失败不得消耗版本。"""
    owner = await api.admin()
    invalid_layouts = [
        [{**SEARCH, "hint": "任意文字"}],
        [{**SEARCH, "version": 2}],
        [{**SEARCH, "version": True}],
        [{**SEARCH, "type": "UNKNOWN"}],
        [{**AD, "banner": {"art": "CARE", "target": "https://example.org"}}],
        [{**AD, "style": "absolute"}],
        [{**CAROUSEL, "slides": SLIDES[:1]}],
        [{**CAROUSEL, "intervalMs": 3000.0}],
        [{**GRID, "source": "PRIVATE"}],
        [{**GRID, "priceCents": 1}],
        [{**GRID, "columns": True}],
        [AD, AD],
        [SEARCH, {**SEARCH, "id": 2}],
        [{**GRID, "id": index} for index in range(1, 5)],
        [{**AD, "id": index} for index in range(1, 22)],
    ]
    for layout in invalid_layouts:
        await owner.request("PUT", PATH, {**CREATE, "components": layout}, status=422)
    for extra in (
        {"name": "  "},
        {"name": "<script>"},
        {"pageId": None},
        {"action": "SAVE"},
        {"action": "PUBLISH", "pageId": 1},
        {"shop": "songyu"},
    ):
        await owner.request("PUT", PATH, {**CREATE, **extra}, status=422)
    assert await owner.get(PATH) == EMPTY

    # 空白与只有间距的草稿均可保存，但不能作为买家首页。
    for revision in range(1, 21):
        body = {**CREATE, "revision": revision, "components": [] if revision == 1 else [SPACER]}
        await owner.request("PUT", PATH, body)
        if revision <= 2:
            publish = {"action": "PUBLISH", "pageId": revision + 1, "revision": revision + 1}
            await owner.request("PUT", PATH, publish, status=422)
    await owner.request("PUT", PATH, {**CREATE, "revision": 21}, status=409)
    assert len((await owner.get(PATH))["pages"]) == 20
    assert (await api.get("/shop"))["home"] is None


async def test_unknown_persisted_layout(api: Api, runtime: Runtime) -> None:
    """模拟旧服务遇到未来组件版本。买家保留固定首页，运营端不能悄悄覆盖未知配置。"""
    owner = await api.admin()
    initial = await api.get("/shop")
    await owner.request("PUT", PATH, CREATE)
    async with runtime.sessions.begin() as db:
        row = await db.get(StorePages, "qihe")
        assert row is not None
        row.published = {"pageId": 2, "revision": 2, "components": [{**SEARCH, "version": 2}]}
    assert await api.get("/shop") == initial
    await owner.get(PATH, status=409)
    await owner.request("PUT", PATH, {**CREATE, "revision": 2}, status=409)
