"""库存台账只从本次事务中的实际批次取结余，禁止根据页面缓存计算。"""

from sqlalchemy import insert, literal, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from qihe.models.catalog import Batch, InventoryEntry, Product, Sku
from qihe.repositories.base import identifier, now, page_query, page_records


async def append(
    db: AsyncSession,
    shop: str,
    batch_id: str,
    order_id: str | None,
    request_id: str,
    kind: str,
    quantity: int,
    physical_delta: int,
    locked_delta: int,
    *,
    ticket_id: str | None = None,
) -> None:
    """按已锁定的批次一次插入库存快照。无匹配即中断上层事务，防止库存与台账分离。"""
    columns = (
        "id",
        "created_at",
        "shop",
        "product_id",
        "sku_id",
        "batch_id",
        "order_id",
        "ticket_id",
        "request_id",
        "title",
        "sku_label",
        "lot_no",
        "kind",
        "quantity",
        "physical_delta",
        "locked_delta",
        "physical",
        "locked",
    )
    source = (
        select(
            literal(identifier()),
            literal(now()),
            Product.shop,
            Product.id,
            Sku.id,
            Batch.id,
            literal(order_id),
            literal(ticket_id),
            literal(request_id),
            Product.title,
            Sku.label,
            Batch.lot_no,
            literal(kind),
            literal(quantity),
            literal(physical_delta),
            literal(locked_delta),
            Batch.physical,
            Batch.locked,
        )
        .select_from(Product)
        .join(Sku, Sku.product_id == Product.id)
        .join(Batch, Batch.sku_id == Sku.id)
        .where(Product.shop == shop, Batch.id == batch_id)
    )
    statement = insert(InventoryEntry).from_select(columns, source).returning(InventoryEntry.id)
    if not await db.scalar(statement):
        raise RuntimeError("库存流水未找到归属批次")


async def restock(db: AsyncSession, batch_id: str, quantity: int) -> bool:
    """仓配已锁定商品且核实资格后，按原批次实收数增加在库，防止整型溢出。"""
    change = (
        update(Batch)
        .where(
            Batch.id == batch_id, Batch.recalled.is_(False), Batch.physical <= 2147483647 - quantity
        )
        .values(physical=Batch.physical + quantity)
    )
    return await db.scalar(change.returning(Batch.id)) is not None


async def entries(
    db: AsyncSession, shop: str, sku_id: str | None, order_id: str | None, offset: int, limit: int
) -> tuple[list[InventoryEntry], int]:
    """按本店、规格及原单交集筛选后分页。"""
    ids = select(InventoryEntry.id).where(InventoryEntry.shop == shop)
    if sku_id:
        ids = ids.where(InventoryEntry.sku_id == sku_id)
    if order_id:
        ids = ids.where(InventoryEntry.order_id == order_id)
    ordering = (InventoryEntry.created_at.desc(), InventoryEntry.id)
    return await page_records(
        db, page_query(InventoryEntry, ids.order_by(*ordering), offset, limit).order_by(*ordering)
    )
