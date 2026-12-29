"""按当前门店、类目、启用状态读取上传图，外部仅凭图片编号无法读取。"""

from collections.abc import Collection

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from qihe.models.catalog import Artwork as Artwork
from qihe.models.catalog import Product
from qihe.models.store_pages import StorePages
from qihe.repositories.base import page_query, page_records


async def current(db: AsyncSession, shop: str, key: str) -> Artwork | None:
    """撤回和编辑先持有门店独占锁，读操作在同一门店共享锁内完成。"""
    return await db.scalar(
        select(Artwork).where(Artwork.shop == shop, Artwork.id == key, Artwork.active)
    )


async def referenced(db: AsyncSession, shop: str, key: str) -> bool:
    """下架商品和上一版首页仍可恢复，草稿仍可能发布，须先移除全部引用。"""
    block = {"components": [{"type": "ARTWORK_AD", "imageKey": key}]}
    layout = await db.scalar(
        select(StorePages.shop).where(
            StorePages.shop == shop,
            StorePages.pages.contains([block])
            | StorePages.published.contains(block)
            | StorePages.previous.contains(block),
        )
    )
    if layout:
        return True
    return (
        await db.scalar(
            select(Product.id).where(Product.shop == shop, Product.image_key == key).limit(1)
        )
        is not None
    )


async def selected(
    db: AsyncSession, shop: str, keys: Collection[str]
) -> dict[tuple[str, str], str]:
    """原单历史图只批量获取已过权限检查的图片键，避免逐行查询。"""
    if not keys:
        return {}
    rows = await db.scalars(
        select(Artwork).where(Artwork.shop == shop, Artwork.id.in_(keys), Artwork.active)
    )
    return {(item.department, item.id): item.image_data for item in rows}


async def available(
    db: AsyncSession, shop: str, department: str | None, offset: int, limit: int
) -> tuple[list[Artwork], int]:
    """当前页限定本店有效素材，标题和原图均不入库。"""
    ids = select(Artwork.id).where(Artwork.shop == shop, Artwork.active)
    if department:
        ids = ids.where(Artwork.department == department)
    sort = (Artwork.created_at.desc(), Artwork.id)
    page = page_query(Artwork, ids.order_by(*sort), offset, limit)
    return await page_records(db, page.order_by(*sort))
