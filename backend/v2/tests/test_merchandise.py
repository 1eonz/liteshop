"""通过实际建品和复核接口核对分类、规格、报价失效与归档边界。"""

import asyncio
from datetime import timedelta
from uuid import uuid4

from qihe.repositories.base import now
from tests.client import Api, Json
from tests.employees import employee

GROUPS = "/admin/categories"
GOODS = "/admin/products"


def product_draft(department: str = "DAILY") -> Json:
    """独立构造无库存的合成商品，修改字段时不影响其他测试。"""
    return {
        "department": department,
        "categoryId": "",
        "title": "演示新品",
        "subtitle": "本机测试",
        "imageKey": {"DAILY": "towel", "PRIVATE": "ring", "OTC": "lozenge"}[department],
        "description": "本机示例",
        "returnPolicy": "未拆封可申请退货",
        "maxPerOrder": 12,
        "warning": "本机测试",
        "approvalNo": "合成依据" if department == "OTC" else "",
        "manufacturer": "示例厂家",
        "instructions": "仅演示" if department == "OTC" else "",
        "skus": [
            {"label": "示例单件", "priceCents": 605, "weightGrams": 100, "lowStockThreshold": 0}
        ],
    }


async def test_category_and_product_approval(api: Api) -> None:
    """受限草稿与分类只在获准范围可见，编辑者不能自审；撤下并归档仍保留订单依据。"""
    owner = await api.admin()
    editor = await employee(api, owner, "CATALOG")
    reviewer = await employee(api, owner, "REVIEWER")
    category = {"name": "  独立分组  ", "department": "PRIVATE", "position": 5}
    row = await editor.post(GROUPS, category)
    assert row["name"] == "独立分组"
    await editor.post(GROUPS, category, status=409)
    await editor.post(GROUPS, {**category, "name": "　"}, status=422)
    await reviewer.post(GROUPS, category, status=403)
    assert (await reviewer.get(GROUPS))["items"] == [row]
    assert not (await api.get("/products"))["categories"]
    adult = await (await api.buyer()).adult()
    assert (await adult.get("/products", department="PRIVATE"))["categories"] == [row]
    draft = {**product_draft("PRIVATE"), "categoryId": row["id"]}
    await editor.post(GOODS, {**product_draft(), "categoryId": row["id"]}, status=409)
    await (await api.admin("songyu")).post(GOODS, draft, status=404)
    for patch in (
        {"imageKey": "towel"},
        {"warning": " "},
        {"title": "https://example.org"},
        {"description": "<iframe>"},
        {"skus": draft["skus"] * 2},
    ):
        await editor.post(GOODS, {**draft, **patch}, status=422)
    rid = str(uuid4())
    a, b = await asyncio.gather(
        owner.post(GOODS, draft, rid=rid), owner.post(GOODS, draft, rid=rid)
    )
    assert a == b and a["requiresOtherReviewer"] and not a["published"]
    path = GOODS + "/" + a["id"]
    change = {"revision": 1, "published": True}
    await owner.request("PUT", path, change, status=403)
    await editor.request("PUT", path, change, status=403)
    posted = await reviewer.request("PUT", path, change)
    assert posted["published"] and not posted["requiresOtherReviewer"]
    assert not (await api.get("/products", categoryId=row["id"]))["list"]
    assert (await adult.get("/products", categoryId=row["id"]))["total"] == 1
    assert (await owner.get("/admin/summary"))["lowStock"] == 1
    assert (await owner.get(GOODS, lowStock=True))["list"][0]["id"] == a["id"]
    request = {"revision": 1, "active": False, "position": 3, "name": "独立分类"}
    edit = GROUPS + "/" + row["id"]
    await editor.request("PUT", edit, request, status=409)
    await editor.request("PUT", path + "/draft", {**draft, "revision": 2}, status=409)
    await reviewer.request("PUT", path, {"revision": 2, "published": False})
    await editor.request("PUT", path + "/archive", {"revision": 3, "archived": True})
    assert (await editor.get(GOODS, archived=True))["list"][0]["id"] == a["id"]
    await editor.request("PUT", edit, request)
    restored = await editor.request("PUT", path + "/archive", {"revision": 4, "archived": False})
    assert not restored["published"] and restored["categoryId"] == ""


async def test_sku_identity_and_pagination(api: Api) -> None:
    """无引用的规格可移除，已入库的规格不可更名或删除；阈值为零时仅售罄预警。"""
    owner = await api.admin()
    draft = product_draft()
    product = await owner.post(GOODS, draft)
    path = GOODS + "/" + product["id"]
    sku = draft["skus"][0]
    altered = await owner.request(
        "PUT", path + "/draft", {**draft, "revision": 1, "skus": [{**sku, "label": "新规格"}]}
    )
    assert altered["skus"][0]["id"] != product["skus"][0]["id"]
    current = altered["skus"][0]
    await owner.post(
        "/admin/skus/" + current["id"] + "/batches",
        {
            "lotNo": "ABC",
            "quantity": 2,
            "expiresOn": (now().date() + timedelta(days=90)).isoformat(),
        },
    )
    await owner.request("PUT", path + "/draft", {**draft, "revision": 3}, status=409)
    await owner.request(
        "PUT",
        path + "/draft",
        {**draft, "revision": 3, "skus": [{**sku, "id": current["id"]}]},
        status=409,
    )
    changed = await owner.request(
        "PUT",
        path + "/draft",
        {
            **draft,
            "revision": 3,
            "skus": [{**sku, "label": "新规格", "id": current["id"], "priceCents": 610}],
        },
    )
    assert changed["skus"][0]["id"] == current["id"]
    await owner.request("PUT", path, {"revision": 4, "published": True})
    assert (await owner.get(GOODS, lowStock=True))["total"] == 0
    buyer = await api.buyer()
    original = await buyer.draft([{"skuId": current["id"], "quantity": 1}])
    await owner.request("PUT", path, {"revision": 5, "published": False})
    await owner.request("PUT", path, {"revision": 6, "published": True})
    await buyer.post("/orders", original, status=409)


async def test_rank_before_slicing(api: Api) -> None:
    """包含特殊字面的查询仍按全等、前缀、子串及副标题命中稳定分页，空查询保留原顺序。"""
    owner = await api.admin()
    term = "分组%_"
    for title in ("示例一", "示例" + term, term + "开头", term):
        row = await owner.post(GOODS, {**product_draft(), "title": title, "subtitle": term})
        await owner.request("PUT", GOODS + "/" + row["id"], {"revision": 1, "published": True})
    for reader, path in ((owner, GOODS), (api, "/products")):
        pages = [await reader.get(path, q=term, page=index, size=1) for index in range(1, 5)]
        assert all(page["total"] == 4 for page in pages)
        assert [page["list"][0]["title"] for page in pages] == [
            term,
            term + "开头",
            "示例" + term,
            "示例一",
        ]
