"""库存和订单条件失效时的拒绝、完整回滚和恢复。只调整当前测试命名空间。"""

from copy import deepcopy
from datetime import timedelta
from uuid import uuid4

import pytest
from sqlalchemy import select, update

from qihe.core.errors import ApiError
from qihe.models.base import now
from qihe.models.catalog import Batch, Product, Sku
from qihe.models.orders import Allocation, Order
from qihe.repositories import catalog as stock
from qihe.services import catalog, inventory
from qihe.services.context import Runtime, unit
from tests.client import ADDRESS, Api, Json
from tests.test_journey import _batches


async def test_inventory_input_replay_and_shop_isolation(api: Api) -> None:
    """越店不可访问，空白批次、伪日期、重复召回不得落账；相同意图重放保留原版本。"""
    admin = await api.admin()
    foreign = await api.admin("songyu")
    product = (await admin.get("/admin/products"))["list"][0]
    sku = product["skus"][0]
    batch = sku["batches"][0]
    path = "/admin/products/" + product["id"]
    body = {"revision": product["revision"], "published": False}
    await foreign.request("PUT", path, body, status=404)
    rid = str(uuid4())
    first = await admin.request("PUT", path, body, rid=rid)
    assert (await admin.request("PUT", path, body, rid=rid))["revision"] == first["revision"]
    intake = "/admin/skus/" + sku["id"] + "/batches"
    new = {
        "lotNo": "新批次",
        "quantity": 1,
        "expiresOn": (catalog.cutoff() + timedelta(days=1)).isoformat(),
    }
    await foreign.post(intake, new, status=404)
    await admin.post(intake, {**new, "lotNo": "　 "}, status=422)
    await admin.post(intake, {**new, "expiresOn": 1600000000}, status=422)
    recall = "/admin/batches/" + batch["id"] + "/recalls"
    action = {"reason": "停止销售"}
    await foreign.post(recall, action, status=404)
    await admin.post(recall, {"reason": " "}, status=422)
    recall_id = str(uuid4())
    result = await admin.post(recall, action, rid=recall_id)
    assert result == await admin.post(recall, action, rid=recall_id)
    await admin.post(recall, action, status=409)
    await admin.request("PUT", path, {"revision": first["revision"] + 1, "published": True})
    # 下次分配跳过召回的第一批，取消也只释放实际分配到的第二批。
    buyer = await api.buyer()
    created = await buyer.order(sku["id"])
    assert await _batches(admin, sku["id"]) == [(1, 0), (39, 1)]
    await buyer.post("/orders/" + created["id"] + "/cancellations")
    assert await _batches(admin, sku["id"]) == [(1, 0), (39, 0)]


async def test_atomic_stock_guards_and_rollback(api: Api, runtime: Runtime) -> None:
    """模拟错误分配、条件更新竞争和重复释放，交易必须整体回滚而不是只回滚出错的最后一行。"""
    buyer = await api.buyer()
    admin = await api.admin()
    sku = await buyer.sku()
    spare = await buyer.sku(index=1)
    order = await buyer.order(sku)
    order_id = order["id"]
    for reason in ("missing", "over", "stale", "repeat"):
        with pytest.raises(ApiError) as error:
            async with unit(runtime, "qihe", uuid4()) as work:
                if reason == "missing":
                    await inventory.finish(work, [], shipping=True)
                elif reason == "repeat":
                    allocations = await stock.allocations(work.db, order_id)
                    await inventory.finish(work, allocations, shipping=False)
                    await inventory.finish(work, allocations, shipping=False)
                else:
                    current = (await catalog.select_skus(work, [spare], editing=True))[spare].sku
                    if reason == "stale":
                        # 在读完业务快照后改变数据库条件，验证 SQL 自身的最后一道防重占用检查。
                        await work.db.execute(
                            update(Batch)
                            .where(Batch.sku_id == spare)
                            .values(recalled=True)
                            .execution_options(synchronize_session=False)
                        )
                    await inventory.reserve(work, order_id, current, 41)
        assert error.value.status == 409
        assert await _batches(admin, sku) == [(1, 1), (39, 0)]
        assert await _batches(admin, spare) == [(1, 0), (39, 0)]
        async with runtime.sessions() as db:
            allocations = await stock.allocations(db, order_id)
            assert len(allocations) == 1 and allocations[0].state == "RESERVED"


async def test_review_keeps_history_without_payment(api: Api, runtime: Runtime) -> None:
    """地址地域、运费、确认、归属、限购、原批次数量逐个失效，只能查历史和核对，不能签发支付。"""
    buyer = await api.buyer()
    sku = await buyer.sku("OTC")
    order = await buyer.order(sku, quantity=2)
    order_id = order["id"]
    path = "/orders/" + order_id
    async with runtime.sessions() as db:
        original = await db.get(Order, order_id)
        assert original
        groups = deepcopy(original.groups)
        product_id = await db.scalar(select(Sku.product_id).where(Sku.id == sku))
    fee = deepcopy(groups)
    fee[0]["freightCents"] = 1
    wrong: list[Json] = deepcopy(groups)
    wrong[0]["items"][0]["productId"] = uuid4().hex
    # 改动均各自还原，避免前一种故障掩盖后一种；还原完毕后须仍可按原订单支付。
    for patch, message in (
        ({"address_secret": runtime.security.seal(json_address("青海省"))}, "配送条件已不适用"),
        ({"groups": fee}, "配送条件已变化"),
        ({"otc_consent": False}, "缺少必要"),
        ({"groups": wrong}, "商品状态已变化"),
        ({"expires_at": now() - timedelta(seconds=1)}, "已超时"),
    ):
        async with runtime.sessions.begin() as db:
            await db.execute(update(Order).where(Order.id == order_id).values(**patch))
        detail = await buyer.get(path)
        assert not detail["canPay"] and message in detail["holdReason"]
        await buyer.post(path + "/payments", status=409)
        async with runtime.sessions.begin() as db:
            await db.execute(
                update(Order)
                .where(Order.id == order_id)
                .values(
                    groups=groups,
                    address_secret=original.address_secret,
                    otc_consent=True,
                    expires_at=original.expires_at,
                )
            )
    async with runtime.sessions.begin() as db:
        await db.execute(update(Product).where(Product.id == product_id).values(max_per_order=1))
    assert "上限" in (await buyer.get(path))["holdReason"]
    async with runtime.sessions.begin() as db:
        await db.execute(update(Product).where(Product.id == product_id).values(max_per_order=2))
        # 实物仍被锁定而分配记录显示已释放，复核必须先冻结这笔不一致的原单。
        await db.execute(
            update(Allocation).where(Allocation.order_id == order_id).values(state="RELEASED")
        )
    assert "原分配" in (await buyer.get(path))["holdReason"]
    # 把历史快照改成一件，分配恢复两件，单个批次合法仍须校验汇总。
    one: list[Json] = deepcopy(groups)
    one[0]["items"][0]["quantity"] = 1
    async with runtime.sessions.begin() as db:
        await db.execute(
            update(Allocation).where(Allocation.order_id == order_id).values(state="RESERVED")
        )
        await db.execute(update(Order).where(Order.id == order_id).values(groups=one))
    assert "库存分配异常" in (await buyer.get(path))["holdReason"]
    async with runtime.sessions.begin() as db:
        await db.execute(update(Order).where(Order.id == order_id).values(groups=groups))
    assert (await buyer.pay(order_id))["paymentStatus"] == "SUCCESS"


def json_address(province: str) -> str:
    """生成符合订单快照格式的虚构地址，只替换省份触发配送范围发生变化的路径。"""
    from qihe.schemas.checkout import Address

    return Address.model_validate({**ADDRESS, "province": province}).model_dump_json()


async def test_quote_unavailable_sku_replay_and_total_overflow(api: Api, runtime: Runtime) -> None:
    """未知规格与非法地区不能结算，重试只返回原报价，整数分合计过大时拒绝而不截断。"""
    buyer = await api.buyer()
    sku = await buyer.sku()
    body = {"items": [{"skuId": sku, "quantity": 2}], "province": "浙江省"}
    await buyer.post("/quotes", {**body, "province": "浙江省附加"}, status=422)
    await buyer.post(
        "/quotes", {**body, "items": [{"skuId": uuid4().hex, "quantity": 1}]}, status=404
    )
    rid = str(uuid4())
    assert await buyer.post("/quotes", body, rid=rid) == await buyer.post("/quotes", body, rid=rid)
    async with runtime.sessions.begin() as db:
        await db.execute(update(Sku).where(Sku.id == sku).values(price_cents=2**30))
    await buyer.post("/quotes", body, status=409)
