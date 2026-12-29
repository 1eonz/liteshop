"""分仓实物与采购收退流水。仅主仓批次参加零售预占，移动库存时不能改写或跨越预占。"""

from typing import cast

from qihe.core.errors import conflict, invalid, missing
from qihe.core.publication import plain
from qihe.repositories import catalog as goods
from qihe.repositories import supply as repo
from qihe.repositories.base import insert
from qihe.schemas.common import PaginationQuery
from qihe.schemas.supply import (
    MoveAction,
    StockMove,
    StockMoveCreate,
    StockMovesResponse,
    WarehouseBalance,
)
from qihe.services import catalog, supply
from qihe.services.context import Work


async def record(
    work: Work,
    batch: goods.Batch,
    action: MoveAction,
    quantity: int,
    before: int,
    after: int,
    reason: str,
    warehouse_id: str = supply.MAIN,
    target_id: str = "",
) -> repo.StockMove:
    """记录源仓变化及唯一目标，同一仓的相邻流水可用前后实数复核。"""
    return await insert(
        work.db,
        repo.StockMove(
            shop=work.store.code,
            batch_id=batch.id,
            action=action,
            quantity=quantity,
            warehouse_id=None if warehouse_id == supply.MAIN else warehouse_id,
            target_id=target_id if target_id and target_id != supply.MAIN else None,
            before=before,
            after=after,
            reason_secret=work.security.seal(reason),
            actor_id=work.actor,
            request_id=str(work.request_id),
        ),
    )


def _view(work: Work, row: repo.StockMove) -> StockMove:
    """采购退货原因可能含供货信息，仓配只可看到同岗调拨、盘点所需记录。"""
    target = (row.target_id or supply.MAIN) if row.action == "TRANSFER" else ""
    reason = (
        work.security.open(row.reason_secret)
        if supply.manages(work) or row.action in ("COUNT", "TRANSFER")
        else ""
    )
    return StockMove(
        id=row.id,
        batch_id=row.batch_id,
        warehouse_id=row.warehouse_id or supply.MAIN,
        target_id=target,
        action=cast(MoveAction, row.action),
        quantity=row.quantity,
        before=row.before,
        after=row.after,
        reason=reason,
        created_at=row.created_at,
        actor_id=row.actor_id,
    )


async def _locate(work: Work, key: str, editing: bool) -> tuple[goods.Product, goods.Batch]:
    """先核对本店商品，再以有权访问的批次查询分仓数据；读写共用商品行锁协议。"""
    rows = await goods.products(work.db, work.store.code, batch_id=key, editing=editing)
    if not rows:
        raise missing()
    batch = next(b for sku in rows[0].skus for b in sku.batches if b.id == key)
    return rows[0], batch


async def history(work: Work, batch_id: str, page: PaginationQuery) -> StockMovesResponse:
    """仓库余额含零库存备货仓，顾客订单锁定量仅属于主仓。"""
    _, batch = await _locate(work, batch_id, False)
    shop = work.store.code
    result = [
        WarehouseBalance(warehouse_id=supply.MAIN, physical=batch.physical, locked=batch.locked)
    ]
    balances = await repo.balances(work.db, shop, batch_id)
    for warehouse in await repo.warehouses(work.db, shop):
        row = balances.get(warehouse.id)
        result.append(
            WarehouseBalance(
                warehouse_id=warehouse.id, physical=row.physical if row else 0, locked=0
            )
        )
    moves, total = await repo.moves(work.db, shop, batch_id, page.offset, page.size)
    return StockMovesResponse(
        list=[_view(work, item) for item in moves],
        total=total,
        page=page.page,
        size=page.size,
        balances=result,
    )


async def _stock(
    work: Work, batch: goods.Batch, warehouse_id: str, rows: dict[str, repo.WarehouseStock]
) -> goods.Batch | repo.WarehouseStock:
    """在本店锁下按需创建分仓余额，首次移入也只会产生一条仓位记录。"""
    if warehouse_id == supply.MAIN:
        return batch
    if warehouse_id not in rows:
        rows[warehouse_id] = await insert(
            work.db, repo.WarehouseStock(warehouse_id=warehouse_id, batch_id=batch.id, physical=0)
        )
    return rows[warehouse_id]


async def move(work: Work, body: StockMoveCreate) -> StockMove:
    """调拨同一事务一减一增。盘点按绝对数量记账，读数过时要求仓配重新核实。"""
    replay = await work.intent("createStockMove", body)
    shop = work.store.code
    if replay:
        previous = await repo.move(work.db, shop, replay.resource)
        if previous is None:
            raise missing()
        return _view(work, previous)
    reason = plain(body.reason, "reason")
    transfer = body.action == "TRANSFER"
    if transfer != bool(body.target_id) or body.target_id == body.warehouse_id:
        raise invalid("targetId")
    if transfer and body.quantity < 1:
        raise invalid("quantity")
    allowed = {row.id for row in await repo.warehouses(work.db, shop) if row.active}
    allowed.add(supply.MAIN)
    if body.warehouse_id not in allowed or transfer and body.target_id not in allowed:
        raise missing()
    product, batch = await _locate(work, body.batch_id, True)
    rows = await repo.balances(work.db, shop, batch.id)
    source = await _stock(work, batch, body.warehouse_id, rows)
    before = source.physical
    if before != body.expected:
        raise conflict("源仓实物量已变化，请重新盘点")
    after = before - body.quantity if transfer else body.quantity
    if after < (batch.locked if source is batch else 0):
        raise conflict("不能减少已占用或不存在的库存")
    if (transfer or after > before) and (product.archived or not catalog.usable(batch)):
        raise conflict("归档、召回或效期不足的批次不能调拨或盘盈")
    if transfer:
        target = await _stock(work, batch, body.target_id, rows)
        if target.physical + body.quantity > 1_000_000:
            raise conflict("目标仓批次实物量超过上限")
        target.physical += body.quantity
    source.physical = after
    if before != after and supply.MAIN in (body.warehouse_id, body.target_id):
        product.revision += 1
    item = await record(
        work,
        batch,
        body.action,
        body.quantity,
        before,
        after,
        reason,
        body.warehouse_id,
        body.target_id,
    )
    await work.record(
        "createStockMove", item.id, body, change=f"分仓 {body.action} {before}→{after}"
    )
    return _view(work, item)
