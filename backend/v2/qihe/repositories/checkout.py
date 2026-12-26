"""购物车、地址簿和报价的账户级检索。调用前由服务锁住当前账户。"""

from sqlalchemy import delete, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from qihe.models.checkout import Address as Address
from qihe.models.checkout import CartLine as CartLine
from qihe.models.checkout import Quote as Quote


async def addresses(db: AsyncSession, actor: str) -> list[Address]:
    """本人地址按默认优先、最近添加在前展示。"""
    query = (
        select(Address)
        .where(Address.account_id == actor)
        .order_by(Address.is_default.desc(), Address.created_at.desc())
    )
    return list(await db.scalars(query))


async def address(db: AsyncSession, actor: str, reference: str) -> Address | None:
    """更新和删除同时限定账户与地址编号。"""
    return await db.scalar(
        select(Address).where(Address.id == reference, Address.account_id == actor)
    )


async def clear_default(db: AsyncSession, actor: str) -> None:
    """将原默认地址置为普通，随后在同一事务写入新默认地址。"""
    await db.execute(
        update(Address)
        .where(Address.account_id == actor, Address.is_default.is_(True))
        .values(is_default=False)
    )


async def remove_address(db: AsyncSession, row: Address) -> None:
    """只删除地址簿条目，历史订单独立保存收件快照。"""
    await db.delete(row)


async def cart(db: AsyncSession, actor: str) -> list[CartLine]:
    """按加入顺序返回本人清单，不提前丢弃已下架行。"""
    query = select(CartLine).where(CartLine.account_id == actor).order_by(CartLine.created_at)
    return list(await db.scalars(query))


async def remove_cart(db: AsyncSession, actor: str, sku_id: str) -> bool:
    """按持有人与规格精确删除，影响行数区分越权或不存在。"""
    change = (
        delete(CartLine)
        .where(CartLine.account_id == actor, CartLine.sku_id == sku_id)
        .returning(CartLine.id)
    )
    return await db.scalar(change) is not None


async def quote(db: AsyncSession, actor: str, token: str) -> Quote | None:
    """独占本人的报价行，防止不同请求号并发消费同一报价。"""
    query = select(Quote).where(Quote.id == token, Quote.account_id == actor).with_for_update()
    return await db.scalar(query)
