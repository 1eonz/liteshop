"""同店订单锁、带旧态条件的流转，以及平台补偿任务需要的最小索引。"""

from sqlalchemy import and_, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import load_only

from qihe.models.identity import Account
from qihe.models.orders import Adjustment as Adjustment
from qihe.models.orders import Order as Order
from qihe.repositories.base import now, page_query, page_records


async def order(
    db: AsyncSession, shop: str, order_id: str, owner: str | None = None, *, editing: bool = True
) -> Order | None:
    """买家必须限定账户，运营或平台核对仍需限定商店。订单是所有资金及履约动作的第一把业务锁。"""
    query = select(Order).where(Order.shop == shop, Order.id == order_id)
    if owner is not None:
        query = query.where(Order.account_id == owner)
    return await db.scalar(
        query.with_for_update(read=not editing).execution_options(populate_existing=True)
    )


async def orders(
    db: AsyncSession, shop: str, owner: str | None, status: str | None, offset: int, limit: int
) -> tuple[list[Order], int]:
    """先裁剪角色和状态，再按页取摘要列；不读取商品快照、配送地址密文和渠道身份。"""
    query = select(Order.id).where(Order.shop == shop)
    if owner is not None:
        query = query.where(Order.account_id == owner)
    if status:
        query = query.where(Order.status == status)
    ordering = (Order.created_at.desc(), Order.id)
    page = page_query(Order, query.order_by(*ordering), offset, limit)
    columns = load_only(
        Order.id,
        Order.number,
        Order.status,
        Order.payment_status,
        Order.total_cents,
        Order.refunded_cents,
        Order.item_count,
        Order.created_at,
        Order.expires_at,
        raiseload=True,
    )
    return await page_records(db, page.options(columns).order_by(*ordering))


async def transition(db: AsyncSession, row: Order, old: str, new: str) -> bool:
    """旧状态不匹配时不推进，交由服务回滚同事务里的库存和资金动作。"""
    change = (
        update(Order)
        .where(Order.id == row.id, Order.status == old)
        .values(status=new, revision=Order.revision + 1)
        .returning(Order.id)
    )
    return await db.scalar(change) is not None


async def payer(db: AsyncSession, row: Order) -> str | None:
    """只按原单的店铺和买家取加密 openid，不接受调用者传入他人身份。"""
    return await db.scalar(
        select(Account.openid_secret).where(
            Account.id == row.account_id, Account.shop == row.shop, Account.role == "BUYER"
        )
    )


async def due(db: AsyncSession) -> list[tuple[str, str]]:
    """先读待处理主键；每笔任务独立事务重新加锁，避免慢渠道阻塞其他订单。"""
    pending = and_(Order.status == "PENDING_PAYMENT", Order.expires_at <= now())
    syncing = and_(Order.status == "SHIPPED", Order.shipping_sync.in_(("PENDING", "FAILED")))
    query = select(Order.shop, Order.id).where(
        or_(pending, syncing, Order.payment_status == "REFUNDING")
    )
    return [(shop, ref) for shop, ref in await db.execute(query.order_by(Order.created_at))]
