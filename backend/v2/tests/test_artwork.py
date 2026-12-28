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
