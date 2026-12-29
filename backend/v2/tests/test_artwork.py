"""用内存合成图片验证上传鉴权、重新编码、素材归属、公开展示和引用撤回。"""

from base64 import b64decode, b64encode
from datetime import timedelta
from io import BytesIO
from uuid import uuid4

from PIL import Image
from PIL.PngImagePlugin import PngInfo
from sqlalchemy import select

from qihe.models.orders import Order
from qihe.repositories.base import now
from qihe.services.context import Runtime
from tests.client import Api, Json
from tests.employees import employee
from tests.test_merchandise import GOODS, product_draft

ROUTE = "/admin/artworks"


def photo(width: int = 100, png: bool = True) -> Json:
    """附带可识别的原始元数据，核实返回值仅保留重新编码的像素。"""
    with BytesIO() as stream:
        info = PngInfo()
        info.add_text("Description", "hidden-location")
        Image.new("RGB", (width, 160), "green").save(
            stream, format="PNG" if png else "JPEG", pnginfo=info
        )
        return {
            "department": "DAILY",
            "mime": "image/png" if png else "image/jpeg",
            "content": b64encode(stream.getvalue()).decode("ascii"),
        }


async def test_upload_checks(api: Api) -> None:
    """非法输入拒绝且不泄露原图，无权限不能读取图库。重试只保留一张图片。"""
    owner = await api.admin()
    other = await api.admin("songyu")
    editor = await employee(api, owner, "CATALOG")
    reviewer = await employee(api, owner, "REVIEWER")
    body = photo()
    await api.post(ROUTE, body, status=401)
    await reviewer.get(ROUTE, status=403)
    await reviewer.post(ROUTE, body, status=403)
    for bad in (
        photo(4097),
        {**body, "mime": "image/jpeg"},
        {**body, "mime": "image/svg+xml"},
        {**body, "content": "data:image/png;base64," + body["content"]},
        {**body, "content": "AAAA"},
        {**body, "content": "A" * 1055000},
    ):
        await editor.post(ROUTE, bad, status=422)
    rid = str(uuid4())
    saved = await editor.post(ROUTE, body, rid=rid)
    assert saved == await editor.post(ROUTE, body, rid=rid)
    await editor.post(ROUTE, photo(png=False), rid=rid, status=409)
    assert (await owner.get(ROUTE))["list"] == [saved]
    assert (await owner.get(ROUTE, department="OTC"))["total"] == 0
    assert not (await other.get(ROUTE))["list"]
    data = b64decode(saved["imageData"], validate=True)
    assert b"hidden-location" not in data and len(data) <= 24576
    with Image.open(BytesIO(data)) as image:
        assert image.format == "JPEG" and not image.getexif()
    target = ROUTE + "/" + saved["imageKey"]
    await other.request("DELETE", target, status=404)
    await reviewer.request("DELETE", target, status=403)
    key = str(uuid4())
    for _ in range(2):
        assert (await editor.request("DELETE", target, rid=key))["ok"]
    assert not (await owner.get(ROUTE))["list"]
    await editor.post(ROUTE, body, rid=rid, status=404)
    await editor.post(GOODS, {**product_draft(), "imageKey": saved["imageKey"]}, status=422)


async def test_uploaded_product(api: Api, runtime: Runtime) -> None:
    """已引用图片不得停用。商品展示、购物车、报价和原单共用一张图，无大字段写入成交快照。"""
    owner = await api.admin()
    buyer = await api.buyer()
    saved = await owner.post(ROUTE, photo(png=False))
    key = saved["imageKey"]
    body = {**product_draft(), "imageKey": key}
    await (await api.admin("songyu")).post(GOODS, body, status=422)
    await owner.post(GOODS, {**product_draft("OTC"), "imageKey": key}, status=422)
    created = await owner.post(GOODS, body)
    assert created["imageData"] == saved["imageData"]
    await owner.request("DELETE", ROUTE + "/" + key, status=409)
    sku = created["skus"][0]["id"]
    await owner.post(
        "/admin/skus/" + sku + "/batches",
        {
            "lotNo": "AA",
            "quantity": 3,
            "expiresOn": (now().date() + timedelta(days=90)).isoformat(),
        },
    )
    await owner.request("PUT", GOODS + "/" + created["id"], {"revision": 2, "published": True})
    for actor, path in ((buyer, "/products"), (owner, GOODS)):
        result = await actor.get(path, q=body["title"])
        assert result["list"][0]["imageData"] == saved["imageData"]
    assert (await buyer.get("/products/" + created["id"]))["imageData"] == saved["imageData"]
    line = {"skuId": sku, "quantity": 1}
    quote = await buyer.post("/quotes", {"province": "浙江", "items": [line]})
    assert quote["groups"][0]["items"][0]["imageData"] == saved["imageData"]
    cart = await buyer.request("PUT", "/cart/items/" + sku, {"quantity": 1, "mode": "ADD"})
    assert cart["items"][0]["imageData"] == saved["imageData"]
    order = await buyer.order(sku)
    assert order["groups"][0]["items"][0]["imageData"] == saved["imageData"]
    async with runtime.sessions() as db:
        snapshot = await db.scalar(select(Order.groups).where(Order.id == order["id"]))
        assert snapshot and "imageData" not in str(snapshot)


async def test_reuse_daily_list_images(api: Api) -> None:
    """同一页仅可省略日用命中图。旧端、换图、跨店和受限商品仍由当前可见范围决定。"""
    owner = await api.admin()
    reviewer = await employee(api, owner, "REVIEWER")
    adult = await api.adult()
    title = "本机列表复用"
    uploads: dict[str, Json] = {}
    for department in ("DAILY", "PRIVATE", "OTC"):
        image = await owner.post(ROUTE, {**photo(), "department": department})
        uploads[department] = image
        draft = {
            **product_draft(department),
            "title": title + department,
            "imageKey": image["imageKey"],
        }
        created = await owner.post(GOODS, draft)
        await reviewer.request(
            "PUT", GOODS + "/" + created["id"], {"revision": created["revision"], "published": True}
        )

    original = await adult.get("/products", q=title)
    assert original["total"] == 3
    assert all(
        row["imageData"] == uploads[row["department"]]["imageData"] for row in original["list"]
    )
    # 以非当前图片模拟已换图的旧页面。即使提示包含全部三种键，也只应节省日用图片。
    stale = "img_" + uuid4().hex
    assert await adult.get("/products", q=title, knownImages=stale) == original
    keys = ",".join(image["imageKey"] for image in uploads.values())
    expected = [
        {**row, "imageData": ""} if row["department"] == "DAILY" else row
        for row in original["list"]
    ]
    assert await adult.get("/products", q=title, knownImages=keys) == {**original, "list": expected}
    assert await adult.get("/products", q=title) == original
    assert not (await api.get("/products", department="PRIVATE", knownImages=keys))["list"]
    other = api.with_headers(**{"X-Shop-Code": "songyu"})
    assert not (await other.get("/products", q=title, knownImages=keys))["list"]


async def test_image_hint_shape(api: Api) -> None:
    """12 个键恰好达到契约长度。重复查询字段不能被框架悄悄合并为最后一个值。"""
    keys = ["img_" + uuid4().hex for _ in range(12)]
    longest = ",".join(keys)
    packaged = await api.get("/products")
    assert packaged["list"] and all("imageData" not in row for row in packaged["list"])
    assert await api.get("/products", knownImages=longest) == packaged
    for bad in ("", "towel", "img_" + "A" * 32, keys[0] + ",", longest + "," + keys[0]):
        await api.get("/products", knownImages=bad, status=422)
    response = await api.client.get(
        "/products", params=[("knownImages", keys[0]), ("knownImages", keys[1])]
    )
    assert response.status_code == 422 and keys[0] not in response.text
