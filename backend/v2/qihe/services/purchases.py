"""采购单与实物同事务核对。退货始终扣原批次的主仓可用实物，不恢复顾客已使用的库存。"""

from typing import cast

from qihe.core.errors import conflict, invalid, missing
from qihe.core.publication import plain
from qihe.repositories import catalog as goods
from qihe.repositories import supply as repo
from qihe.repositories.base import insert
from qihe.schemas.common import PageResponse, PaginationQuery
from qihe.schemas.supply import PurchaseCreate, PurchaseResponse, PurchaseStatus, PurchaseUpdate
from qihe.services import catalog, ledger, stock_moves, supply
from qihe.services.context import Work


def _show(work: Work, row: repo.Purchase, batch: goods.Batch | None) -> PurchaseResponse:
    """仓配仅需了解应收件数和规格；供应商快照与采购价仅供有设置权的管理者。"""
    manager = supply.manages(work)
    return PurchaseResponse(
        id=row.id,
        supplier_id=row.supplier_id if manager else "",
        supplier_name=row.supplier_name if manager else "",
        sku_id=row.sku_id,
        title=row.title,
        sku_label=row.sku_label,
        quantity=row.quantity,
        unit_cents=row.unit_cents if manager else 0,
        status=cast(PurchaseStatus, row.status),
        returned=row.returned,
        batch_id=row.batch_id or "",
        lot_no=batch.lot_no if batch else "",
        expires_on=batch.expires_on if batch else None,
        revision=row.revision,
        created_at=row.created_at,
    )


async def purchases(work: Work, page: PaginationQuery) -> PageResponse[PurchaseResponse]:
    """按本店分页，关联批次仅查询一次。"""
    rows, total = await repo.purchases(work.db, work.store.code, page.offset, page.size)
    batches = await repo.batches(work.db, rows)
    return page.response([_show(work, row, batches.get(row.batch_id or "")) for row in rows], total)


async def _order(work: Work, key: str) -> repo.Purchase:
    """核对本店采购单，跨店目标与不存在的目标使用相同的公开错误。"""
    row = await repo.purchase(work.db, work.store.code, key)
    if not row:
        raise missing()
    return row


async def _current(work: Work, row: repo.Purchase) -> PurchaseResponse:
    """重放只读当前状态，不再办理入库或退货。"""
    batches = await repo.batches(work.db, [row])
    return _show(work, row, batches.get(row.batch_id or ""))


async def create(work: Work, body: PurchaseCreate) -> PurchaseResponse:
    """下采购单时冻结供应商、商品与进价，不提前增加商城库存。"""
    supply.require_manager(work)
    replay = await work.intent("createPurchase", body)
    if replay:
        return await _current(work, await _order(work, replay.resource))
    if body.quantity * body.unit_cents > 2_147_483_647:
        raise invalid("unitCents")
    partner = await repo.supplier(work.db, work.store.code, body.supplier_id)
    selection = (await catalog.select_skus(work, [body.sku_id])).get(body.sku_id)
    if not partner or not selection:
        raise missing()
    if not partner.active or selection.product.archived:
        raise conflict("供应商停用或商品已归档")
    row = await insert(
        work.db,
        repo.Purchase(
            shop=work.store.code,
            supplier_id=partner.id,
            supplier_name=partner.name,
            sku_id=selection.sku.id,
            title=selection.product.title,
            sku_label=selection.sku.label,
            quantity=body.quantity,
            unit_cents=body.unit_cents,
        ),
    )
    await work.record("createPurchase", row.id, body, change=f"采购待入库 {row.quantity} 件")
    return _show(work, row, None)


async def _receive(work: Work, row: repo.Purchase, body: PurchaseUpdate) -> None:
    """仅待入库单可按整笔数量签收一次，同规格已有批号不得重复创建。"""
    if row.status != "PENDING":
        raise conflict("采购单已处理")
    if not body.expires_on or body.quantity or body.reason:
        raise invalid("action")
    lot = plain(body.lot_no, "lotNo")
    supplier = await repo.supplier(work.db, work.store.code, row.supplier_id)
    selection = (await catalog.select_skus(work, [row.sku_id], editing=True)).get(row.sku_id)
    if not selection or not supplier or not supplier.active or selection.product.archived:
        raise conflict("供货方或商品状态已变动，请重新核实")
    if body.expires_on <= catalog.cutoff() or any(b.lot_no == lot for b in selection.sku.batches):
        raise conflict("该批号已登记或效期不足")
    batch = await insert(
        work.db,
        goods.Batch(
            sku_id=row.sku_id, lot_no=lot, expires_on=body.expires_on, physical=row.quantity
        ),
    )
    row.status = "RECEIVED"
    row.batch_id = batch.id
    selection.product.revision += 1
    await ledger.record(work, "RECEIVE", batch.id, row.quantity)
    await stock_moves.record(work, batch, "RECEIVE", row.quantity, 0, row.quantity, "采购入库")


async def _return(work: Work, row: repo.Purchase, quantity: int, reason: str) -> None:
    """只从采购来源批次扣减未被顾客锁定的主仓实物，累计不得超采。"""
    if quantity < 1:
        raise invalid("quantity")
    if row.status != "RECEIVED" or quantity > row.quantity - row.returned:
        raise conflict("已超采购可退上限")
    selection = (await catalog.select_skus(work, [row.sku_id], editing=True)).get(row.sku_id)
    if not selection:
        raise missing()
    batch = next((b for b in selection.sku.batches if b.id == row.batch_id), None)
    if not batch or batch.physical - batch.locked < quantity:
        raise conflict("原批次主仓可退实物不足")
    before = batch.physical
    batch.physical -= quantity
    selection.product.revision += 1
    row.returned += quantity
    if row.returned == row.quantity:
        row.status = "RETURNED"
    await stock_moves.record(work, batch, "RETURN", quantity, before, batch.physical, reason)


async def update(work: Work, key: str, body: PurchaseUpdate) -> PurchaseResponse:
    """收货、取消、退货互相排斥。先核对操作权和回执，再校验当前修订并记录结果。"""
    if body.action != "RECEIVE":
        supply.require_manager(work)
    replay = await work.intent("updatePurchase", body, key)
    order = await _order(work, key)
    if replay:
        return await _current(work, order)
    if order.revision != body.revision:
        raise conflict("采购单已变更，请重新读取")
    if body.action == "RECEIVE":
        await _receive(work, order, body)
    else:
        if body.lot_no or body.expires_on:
            raise invalid("lotNo")
        reason = plain(body.reason, "reason")
        if body.action == "CANCEL":
            if body.quantity:
                raise invalid("quantity")
            if order.status != "PENDING":
                raise conflict("仅待入库单可取消")
            order.status = "CANCELLED"
            order.cancel_secret = work.security.seal(reason)
        else:
            await _return(work, order, body.quantity, reason)
    order.revision += 1
    await work.record(
        "updatePurchase", order.id, body, key, change=f"采购 {body.action} 版本 {order.revision}"
    )
    return await _current(work, order)
