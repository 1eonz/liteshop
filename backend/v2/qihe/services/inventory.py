"""上架、入库、召回及按原分配变更库存。每个写操作在持有商品锁时执行。"""

from qihe.core.errors import conflict, forbidden, invalid, missing
from qihe.repositories import catalog as repo
from qihe.repositories.base import insert
from qihe.schemas.catalog import (
    AdminProductResponse,
    ProductUpdate,
    RecallCreate,
    RecallResponse,
    StockCreate,
)
from qihe.services import catalog, ledger, notices
from qihe.services.context import Work
from qihe.services.shops import enabled


async def publish(work: Work, product_id: str, body: ProductUpdate) -> AdminProductResponse:
    """重新上架复核店铺范围和资料；下架不受许可过期限制。"""
    replay = await work.intent("updateProduct", body, product_id)
    products = await repo.products(work.db, work.store.code, product_id=product_id, editing=True)
    if not products:
        raise missing()
    product = products[0]
    if replay:
        return catalog.admin_detail(work, product)
    if body.revision != product.revision:
        raise conflict()
    if body.published and product.department != "DAILY" and product.editor_id == work.actor:
        raise forbidden()
    if product.archived:
        raise conflict("请先恢复归档商品")
    if body.published and (
        not enabled(work, product.department) or not catalog.documented(work, product)
    ):
        raise conflict("当前经营范围或审核资料不支持上架")
    product.published = body.published
    product.revision += 1
    await work.record(
        "updateProduct", product.id, body, product_id, change="上架" if body.published else "下架"
    )
    return catalog.admin_detail(work, product)


async def add_batch(work: Work, sku_id: str, body: StockCreate) -> AdminProductResponse:
    """同一规格的同一批号不得重新入库；入库改变可分配批次，旧报价需重新确认。"""
    replay = await work.intent("addBatch", body, sku_id)
    selection = (await catalog.select_skus(work, [sku_id], editing=True)).get(sku_id)
    if selection is None:
        raise missing()
    sku = selection.sku
    if replay:
        return catalog.admin_detail(work, selection.product)
    if selection.product.archived:
        raise conflict("归档商品不接受新批次")
    lot = body.lot_no.strip()
    if not lot:
        raise invalid("lotNo")
    if body.expires_on <= catalog.cutoff():
        raise conflict("到期日距离当前不超过 30 天，不能进入可售库存")
    if any(b.lot_no == lot for b in sku.batches):
        raise conflict("本规格已登记该批号")
    batch = await insert(
        work.db,
        repo.Batch(sku_id=sku_id, lot_no=lot, expires_on=body.expires_on, physical=body.quantity),
    )
    sku.batches.append(batch)
    selection.product.revision += 1
    await ledger.record(work, "RECEIVE", batch.id, body.quantity)
    await work.record("addBatch", batch.id, body, sku_id, change=f"新批次入库 {body.quantity} 件")
    return catalog.admin_detail(work, selection.product)


async def recall(work: Work, batch_id: str, body: RecallCreate) -> RecallResponse:
    """冻结新销售和履约，不销毁历史关联或直接释放仍在核对中的占用。"""
    replay = await work.intent("recallBatch", body, batch_id)
    products = await repo.products(work.db, work.store.code, batch_id=batch_id, editing=True)
    if not products:
        raise missing()
    product = products[0]
    batch = next(b for s in product.skus for b in s.batches if b.id == batch_id)
    if not replay:
        if not body.reason.strip():
            raise invalid("reason")
        if batch.recalled:
            raise conflict("批次已冻结")
        batch.recalled = True
        batch.recall_reason_secret = work.security.seal(body.reason)
        product.revision += 1
        await ledger.record(work, "RECALL", batch.id, batch.physical)
        await work.record("recallBatch", batch.id, body, batch_id, change="召回并冻结批次")
    affected = await repo.trace(work.db, work.store.code, batch_id)
    if not replay:
        await notices.publish(work, affected, "RECALL", batch_id)
    return RecallResponse(batch_id=batch_id, affected_orders=affected)


async def reserve(work: Work, order_id: str, sku: repo.Sku, quantity: int) -> None:
    """在已按商品加锁的事务中按效期优先分配，任一批次竞争失败都回滚整单。"""
    remaining = quantity
    for batch in sku.batches:
        if not catalog.usable(batch):
            continue
        take = min(remaining, batch.physical - batch.locked)
        if take < 1:
            continue
        if not await repo.reserve(work.db, order_id, batch.id, take, catalog.cutoff()):
            raise conflict("库存已变化，请重新确认")
        await ledger.record(work, "RESERVE", batch.id, take, order_id)
        remaining -= take
        if remaining == 0:
            return
    raise conflict("库存不足，请重新选择规格或数量")


async def finish(work: Work, allocations: list[repo.Allocation], *, shipping: bool) -> None:
    """按原单分配明细一次性释放或出库，不根据当前购物车或退款金额反推数量。"""
    if not allocations:
        raise conflict()
    for item in allocations:
        if not await repo.finish(work.db, item, shipping, catalog.cutoff()):
            raise conflict("批次状态已变化，请核对库存")
        await ledger.record(
            work, "SHIP" if shipping else "RELEASE", item.batch_id, item.quantity, item.order_id
        )
