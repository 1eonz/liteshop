"""在每项测试独立的 PostgreSQL 命名空间模拟历史不一致，验证验收入库与原单变更能整体拒绝。"""

from copy import deepcopy
from uuid import uuid4

import pytest
from sqlalchemy import select, update

from qihe.models.catalog import Batch, InventoryEntry
from qihe.models.funds import Charge, ReturnReceipt, Ticket
from qihe.models.orders import Adjustment, Allocation, Order
from qihe.repositories import ledger
from qihe.services.context import Runtime
from tests.client import ADDRESS, Api, Json
from tests.test_return_inspections import shipment


async def test_corrupted_dispatch(api: Api, runtime: Runtime) -> None:
    """分批发货后分别模拟原单、批次、工单异常。拒绝后不能遗留入库、流水或实收凭证。"""
    owner = await api.admin()
    buyer = await api.buyer()
    sku = await buyer.sku()
    shipped = await shipment(buyer, owner, [{"skuId": sku, "quantity": 2}], ["DAILY"])
    ref = shipped["id"]
    ticket = await buyer.post(
        "/orders/" + ref + "/tickets",
        {"kind": "REFUND", "skuId": sku, "description": "测试", "returnRequested": True},
    )
    items = [{**lot, "condition": "SEALED", "restock": True} for lot in shipped["dispatchLots"]]
    assert len(items) == 2
    body = {"items": items, "evidence": "QA"}
    path = "/admin/tickets/" + ticket["id"] + "/inspections"
    await owner.post("/admin/tickets/" + uuid4().hex + "/inspections", body, status=404)
    await owner.post(path, {**body, "evidence": " "}, status=422)
    await owner.post(path, {**body, "items": items[:1]}, status=422)
    before = await owner.get("/admin/inventory-entries", orderId=ref)
    async with runtime.sessions() as db:
        original = await db.get(Order, ref)
        assert original
        groups = deepcopy(original.groups)
        balances = select(Batch.id, Batch.physical).where(Batch.sku_id == sku)
        stock = {key: qty for key, qty in await db.execute(balances)}
    wrong: list[Json] = deepcopy(groups)
    wrong[0]["items"][0]["productId"] = uuid4().hex
    empty = next(key for key, quantity in stock.items() if quantity == 0)
    change_order = update(Order).where(Order.id == ref)
    allocation = update(Allocation).where(Allocation.order_id == ref)
    batch = update(Batch).where(Batch.id == empty)
    kind = update(Ticket).where(Ticket.id == ticket["id"])
    # 总数异常在逐批复入后才暴露，必须连同前面的批次一起回滚。每种场景修复后再比较真实结余。
    for damage, repair, status in (
        (change_order.values(item_count=3), change_order.values(item_count=2), 409),
        (allocation.values(state="RELEASED"), allocation.values(state="SHIPPED"), 409),
        (batch.values(physical=2**31 - 1), batch.values(physical=0), 409),
        (change_order.values(groups=wrong), change_order.values(groups=groups), 409),
        (kind.values(kind="QUALITY"), kind.values(kind="REFUND"), 404),
    ):
        async with runtime.sessions.begin() as db:
            await db.execute(damage)
        await owner.post(path, body, status=status)
        async with runtime.sessions.begin() as db:
            await db.execute(repair)
            assert (
                await db.scalar(select(ReturnReceipt.id).where(ReturnReceipt.order_id == ref))
                is None
            )
            assert {key: qty for key, qty in await db.execute(balances)} == stock
        assert await owner.get("/admin/inventory-entries", orderId=ref) == before
    receipt = await owner.post(path, body)
    assert receipt["restocked"] == receipt["received"] == 2


async def test_adjustment_guards(api: Api, runtime: Runtime) -> None:
    """空白依据、在途付款及异常到账都会阻止对应的运营动作，失败不能消耗原单修订号。"""
    owner = await api.admin()
    buyer = await api.buyer()
    ref = (await buyer.order(await buyer.sku()))["id"]
    path = "/admin/orders/" + ref + "/changes"
    address = {"action": "ADDRESS", "address": ADDRESS, "reason": "核实地址", "revision": 1}
    await owner.post(path, {"action": "NOTE", "revision": 1, "reason": " "}, status=422)
    pending = await buyer.post("/orders/" + ref + "/payments")
    await owner.post(path, address, status=409)
    await owner.post(path, {"action": "CANCEL", "revision": 1, "reason": "用户申请"}, status=409)
    detail = "/admin/orders/" + ref
    assert (await owner.get(detail))["revision"] == 1
    # 支付成功本身会推进一次订单状态和修订号。使用新版本触发资金核验，避免被旧版本提前拦下。
    await buyer.post("/local/payments/" + pending["paymentId"] + "/results", {"outcome": "SUCCESS"})
    paid = await owner.get(detail)
    assert paid["status"] == "PAID" and paid["revision"] == 2
    async with runtime.sessions.begin() as db:
        await db.execute(update(Charge).where(Charge.order_id == ref).values(needs_review=True))
    await owner.post(path, {**address, "revision": paid["revision"]}, status=409)
    async with runtime.sessions() as db:
        assert await db.scalar(select(Adjustment.id).where(Adjustment.order_id == ref)) is None
        assert await db.scalar(select(Order.revision).where(Order.id == ref)) == paid["revision"]


async def test_inventory_bad_reference(runtime: Runtime) -> None:
    """无真实批次时仓储必须中止事务，不得凭调用方给出的增量生成虚假台账。"""
    with pytest.raises(RuntimeError, match="库存流水未找到归属批次"):
        async with runtime.sessions.begin() as db:
            await ledger.append(db, "qihe", uuid4().hex, None, str(uuid4()), "RECEIVE", 1, 1, 0)
    async with runtime.sessions() as db:
        assert await db.scalar(select(InventoryEntry.id)) is None
