"""共享的仓储写入和事务锁。只负责刷新，不提交上层业务事务。"""

from sqlalchemy import BigInteger, Select, func, literal, select, text, true
from sqlalchemy.ext.asyncio import AsyncSession

from qihe.core.deployment import SCHEMA_HEAD
from qihe.models.base import Base, Record
from qihe.models.base import identifier as identifier
from qihe.models.base import now as now


def page_query[T: Record](
    model: type[T], ids: Select[str], offset: int, limit: int
) -> Select[T, int]:
    """用同一条语句计算总数及有序页，调用方传入已含店铺、权限、状态和稳定排序的主键查询。"""
    total = (
        select(func.count().label("total")).select_from(ids.order_by(None).subquery()).subquery()
    )
    # 指定 bigint 绑定类型，避免驱动重用普通页整数计划时拒绝传入大于 2^31 的越界页。
    page = ids.offset(literal(offset, BigInteger())).limit(limit).subquery()
    # 以总数为左表，越界页仍有一行 (None, total)；同一 MVCC 快照不会出现总数与结果相互矛盾。
    # 外层按相同的稳定顺序排序，具体字段由各域用 load_only 限制。
    return (
        select(model, total.c.total)
        .select_from(total)
        .outerjoin(page, true())
        .outerjoin(model, model.id == page.c.id)
    )


async def page_records[T: Record](db: AsyncSession, query: Select[T, int]) -> tuple[list[T], int]:
    """移除空页占位及关联明细产生的重复父行，只向服务返回当前页实体与实际总数。"""
    rows = (await db.execute(query)).unique().all()
    return [row for row, _ in rows if row is not None], rows[0][1]


async def insert[T: Base](db: AsyncSession, row: T) -> T:
    """立即取得默认主键和时间，唯一约束异常留给整个工作单元处理。"""
    db.add(row)
    await db.flush()
    return row


async def lock_key(db: AsyncSession, key: str) -> None:
    """不存在的资源无法加行锁；事务级 advisory lock 保护并发首写，事务结束自动释放。"""
    await db.execute(select(func.pg_advisory_xact_lock(func.hashtextextended(key, 0))))


async def ping(db: AsyncSession) -> None:
    """检查数据库和本版迁移末端表均已就绪，空库不报告就绪。"""
    from qihe.models.care import CareEntry, Notice, Preference
    from qihe.models.catalog import Artwork
    from qihe.models.identity import Store
    from qihe.models.marketing import Campaign, Entitlement, Membership, OrderReward
    from qihe.models.orders import Order
    from qihe.models.previews import StorePreview
    from qihe.models.profits import OrderCost
    from qihe.models.store_pages import StorePages
    from qihe.models.supply import Purchase, StockMove, Supplier, Warehouse, WarehouseStock

    # 不仅检查列是否存在，也拒绝多头、旧版或未知的新版本。全程只读，避免探活改动业务。
    versions = await db.scalars(text("SELECT version_num FROM alembic_version"))
    if versions.all() != [SCHEMA_HEAD]:
        raise OSError("数据库版本不兼容")
    # 旧店可以没有装修行。只检查读写需要的列，不加载草稿或要求店铺已发布。
    for model in (
        StorePages,
        Artwork,
        Preference,
        Notice,
        CareEntry,
        Purchase,
        StockMove,
        Supplier,
        Warehouse,
        WarehouseStock,
        OrderCost,
        Campaign,
        Entitlement,
        Membership,
        OrderReward,
        StorePreview,
    ):
        await db.execute(select(model).limit(0))
    await db.execute(
        select(
            Order.wechat_app_id,
            Order.wechat_merchant_id,
            Store.private_until,
            Store.freight_revision,
            Order.revision,
            Order.sale_evidence,
            Order.refunded_cents,
        )
        .join(Store, Store.code == Order.shop)
        .limit(1)
    )
