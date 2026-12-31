"""首页的查询和整体写入。所有操作从工作单元取得店号，发布时不在此处单独提交。"""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from qihe.models.store_pages import StorePages as StorePages
from qihe.schemas.store_pages import StorePagesResponse


async def published(db: AsyncSession, shop: str) -> dict[str, object] | None:
    """公开访问只查询一列，即使多份草稿占用较大也不进入买家查询。"""
    return await db.scalar(select(StorePages.published).where(StorePages.shop == shop))


async def current(db: AsyncSession, shop: str) -> StorePages | None:
    """管理端从主键读取完整记录。首次保存前由服务层表示为空页面集合。"""
    # 渠道等候期间可能保存了新稿，重入同一会话时也要获得最新修订。
    return await db.get(StorePages, shop, populate_existing=True)


def save(db: AsyncSession, shop: str, row: StorePages | None, state: StorePagesResponse) -> None:
    """店铺排他锁已由工作单元取得。整体替换 JSON，避免 ORM 忽略内部列表的原地变动。"""
    if row is None:
        row = StorePages(shop=shop)
        db.add(row)
    data = state.model_dump(mode="json", by_alias=True)
    row.revision = state.revision
    row.pages = data["pages"]
    row.published = data["published"]
    row.previous = data["previous"]
