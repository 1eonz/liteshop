"""共享的仓储写入和事务锁。只负责刷新，不提交上层业务事务。"""

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from qihe.models.base import Record
from qihe.models.base import identifier as identifier
from qihe.models.base import now as now


async def insert[T: Record](db: AsyncSession, row: T) -> T:
    """立即取得默认主键和时间，唯一约束异常留给整个工作单元处理。"""
    db.add(row)
    await db.flush()
    return row


async def lock_key(db: AsyncSession, key: str) -> None:
    """不存在的资源无法加行锁；事务级 advisory lock 保护并发首写，事务结束自动释放。"""
    await db.execute(select(func.pg_advisory_xact_lock(func.hashtextextended(key, 0))))


async def ping(db: AsyncSession) -> None:
    """检查数据库和本版迁移末端表均已就绪，空库不报告就绪。"""
    from qihe.models.funds import LateRefund

    await db.execute(select(LateRefund.id).limit(1))
