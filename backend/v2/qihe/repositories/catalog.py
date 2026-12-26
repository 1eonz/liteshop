"""店铺商品查询和批次库存条件更新。所有库存写入先按商品 ID 排序加锁。"""

from collections.abc import Collection
from datetime import date

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from qihe.models.catalog import Batch as Batch
from qihe.models.catalog import Product as Product
from qihe.models.catalog import Sku as Sku
from qihe.models.orders import Allocation as Allocation
from qihe.models.orders import Order
from qihe.repositories.base import insert


async def products(
    db: AsyncSession,
    shop: str,
    *,
    sku_ids: Collection[str] | None = None,
    product_id: str | None = None,
    batch_id: str | None = None,
    editing: bool = False,
) -> list[Product]:
    """主商品行作为并发入口，固定顺序加锁后批量读规格和批次，避免混合读取更新前后数据。"""
    query = select(Product).where(Product.shop == shop)
    if sku_ids is not None:
        query = query.where(Product.skus.any(Sku.id.in_(sku_ids)))
    if product_id is not None:
        query = query.where(Product.id == product_id)
    if batch_id is not None:
        query = query.where(Product.skus.any(Sku.batches.any(Batch.id == batch_id)))
    query = (
        query.order_by(Product.id)
        .with_for_update(read=not editing)
        .options(selectinload(Product.skus).selectinload(Sku.batches))
        .execution_options(populate_existing=True)
    )
    return list(await db.scalars(query))


async def reserve(
    db: AsyncSession, order_id: str, batch_id: str, quantity: int, cutoff: date
) -> bool:
    """再次以 SQL 校验批次和剩余库存，只有成功锁定才写分配明细。"""
    change = (
        update(Batch)
        .where(
            Batch.id == batch_id,
            Batch.recalled.is_(False),
            Batch.expires_on > cutoff,
            Batch.physical - Batch.locked >= quantity,
        )
        .values(locked=Batch.locked + quantity)
        .returning(Batch.id)
    )
    if await db.scalar(change) is None:
        return False
    await insert(db, Allocation(order_id=order_id, batch_id=batch_id, quantity=quantity))
    return True


async def allocations(db: AsyncSession, order_id: str) -> list[Allocation]:
    """以稳定顺序读取原分配。上层先锁订单、再按商品顺序加锁，最后处理批次。"""
    query = select(Allocation).where(Allocation.order_id == order_id).order_by(Allocation.batch_id)
    return list(await db.scalars(query))


async def finish(db: AsyncSession, item: Allocation, shipping: bool, cutoff: date) -> bool:
    """只转移一次 RESERVED。出库扣在库和锁定，释放不增加实物，也不解除召回。"""
    action = "SHIPPED" if shipping else "RELEASED"
    transition = (
        update(Allocation)
        .where(Allocation.id == item.id, Allocation.state == "RESERVED")
        .values(state=action)
        .returning(Allocation.id)
    )
    if await db.scalar(transition) is None:
        return False
    change = (
        update(Batch)
        .where(Batch.id == item.batch_id, Batch.locked >= item.quantity)
        .values(locked=Batch.locked - item.quantity)
    )
    if shipping:
        change = change.where(
            Batch.recalled.is_(False), Batch.expires_on > cutoff, Batch.physical >= item.quantity
        ).values(physical=Batch.physical - item.quantity)
    return await db.scalar(change.returning(Batch.id)) is not None


async def trace(db: AsyncSession, shop: str, batch_id: str) -> list[str]:
    """召回追溯保留已交付记录和未履约占用，排除从未出库的已释放行。"""
    query = (
        select(Order.id)
        .join(Allocation, Allocation.order_id == Order.id)
        .where(Order.shop == shop, Allocation.batch_id == batch_id, Allocation.state != "RELEASED")
        .order_by(Order.id)
    )
    return list(await db.scalars(query))
