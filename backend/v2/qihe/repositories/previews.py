"""授权读取固定当前店铺，和撤销在同一行锁上排序。"""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from qihe.models.previews import StorePreview as StorePreview


async def find(
    db: AsyncSession, shop: str, *, key: str = "", digest: str = "", writing: bool = False
) -> StorePreview | None:
    """内部按资源编号，买家按摘要。只读打开取得共享锁以防响应过程中被撤销。"""
    if not key and not digest:
        return None
    match = StorePreview.id == key if key else StorePreview.code_digest == digest
    return await db.scalar(
        select(StorePreview)
        .where(StorePreview.shop == shop, match)
        .with_for_update(read=not writing)
        # 获取小程序码会释放事务再回来。相同主键也必须重取撤销状态和截止时刻。
        .execution_options(populate_existing=True)
    )
