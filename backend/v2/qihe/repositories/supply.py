"""采购与仓库查询。管理写入在店铺排他锁下完成，商品和批次沿用原来的读写顺序。"""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from qihe.models.catalog import Batch
from qihe.models.supply import Purchase as Purchase
from qihe.models.supply import StockMove as StockMove
from qihe.models.supply import Supplier as Supplier
from qihe.models.supply import Warehouse as Warehouse
from qihe.models.supply import WarehouseStock as WarehouseStock
from qihe.repositories.base import page_query, page_records


async def warehouses(db: AsyncSession, shop: str) -> list[Warehouse]:
    """列出本店全部备货仓。保留停用仓以便读历史调拨去向。"""
    query = (
        select(Warehouse).where(Warehouse.shop == shop).order_by(Warehouse.created_at, Warehouse.id)
    )
    return list(await db.scalars(query))


async def suppliers(db: AsyncSession, shop: str) -> list[Supplier]:
    """只在需要管理供应商的页面读取本店的加密联系方式。"""
    query = select(Supplier).where(Supplier.shop == shop).order_by(Supplier.created_at, Supplier.id)
    return list(await db.scalars(query))


async def supplier(db: AsyncSession, shop: str, key: str) -> Supplier | None:
    """采购新单前按店核对供应商是否仍有效。"""
    return await db.scalar(select(Supplier).where(Supplier.shop == shop, Supplier.id == key))


async def has_stock(db: AsyncSession, warehouse: Warehouse) -> bool:
    """停用仓库前须将该仓实物全部调出，零结余的历史行不阻止停用。"""
    return bool(
        await db.scalar(
            select(WarehouseStock.id)
            .where(WarehouseStock.warehouse_id == warehouse.id, WarehouseStock.physical > 0)
            .limit(1)
        )
    )


async def balances(db: AsyncSession, shop: str, batch_id: str) -> dict[str, WarehouseStock]:
    """从本店仓库读取指定批号的分仓实数，未存放过的仓位由服务层按零展示。"""
    query = (
        select(WarehouseStock)
        .join(Warehouse)
        .where(Warehouse.shop == shop, WarehouseStock.batch_id == batch_id)
    )
    return {item.warehouse_id: item for item in await db.scalars(query)}


async def purchase(db: AsyncSession, shop: str, key: str) -> Purchase | None:
    """只通过本店主键读采购单；写请求进入前已持有门店锁。"""
    return await db.scalar(select(Purchase).where(Purchase.shop == shop, Purchase.id == key))


async def purchases(
    db: AsyncSession, shop: str, offset: int, limit: int
) -> tuple[list[Purchase], int]:
    """先按门店截取采购单主键，按创建时间和唯一编号稳定倒序。"""
    ids = (
        select(Purchase.id)
        .where(Purchase.shop == shop)
        .order_by(Purchase.created_at.desc(), Purchase.id.desc())
    )
    return await page_records(
        db,
        page_query(Purchase, ids, offset, limit).order_by(
            Purchase.created_at.desc(), Purchase.id.desc()
        ),
    )


async def batches(db: AsyncSession, rows: list[Purchase]) -> dict[str, Batch]:
    """从已按店选取的采购单批量读取批号，禁止页面逐单查库。"""
    ids = [row.batch_id for row in rows if row.batch_id]
    if not ids:
        return {}
    return {row.id: row for row in await db.scalars(select(Batch).where(Batch.id.in_(ids)))}


async def move(db: AsyncSession, shop: str, key: str) -> StockMove | None:
    """幂等回执重放读取原流水，不用今天的库存数改写历史操作。"""
    return await db.scalar(select(StockMove).where(StockMove.id == key, StockMove.shop == shop))


async def moves(
    db: AsyncSession, shop: str, batch_id: str, offset: int, limit: int
) -> tuple[list[StockMove], int]:
    """按本店原批次取流水页。相同秒数以主键稳定排序。"""
    ids = (
        select(StockMove.id)
        .where(StockMove.shop == shop, StockMove.batch_id == batch_id)
        .order_by(StockMove.created_at.desc(), StockMove.id.desc())
    )
    return await page_records(
        db,
        page_query(StockMove, ids, offset, limit).order_by(
            StockMove.created_at.desc(), StockMove.id.desc()
        ),
    )
