"""支付、已核实流水、服务工单与退款查询，所有状态更新遵循先锁原订单的顺序。"""

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import load_only

from qihe.models.funds import Charge as Charge
from qihe.models.funds import LateRefund as LateRefund
from qihe.models.funds import Payment as Payment
from qihe.models.funds import Refund as Refund
from qihe.models.funds import ReturnReceipt as ReturnReceipt
from qihe.models.funds import Ticket as Ticket
from qihe.models.orders import Order
from qihe.repositories.base import page_query, page_records


async def charged(db: AsyncSession, order_id: str) -> bool:
    """在原单行锁内判断是否已有任何到账，避免异常多笔收款自动退款。"""
    return await db.scalar(select(Charge.id).where(Charge.order_id == order_id)) is not None


async def late_refund(db: AsyncSession, payment_id: str) -> LateRefund | None:
    """读取迟到退款事件，重新覆盖当前会话可能残留的过时结果。"""
    query = select(LateRefund).where(LateRefund.payment_id == payment_id)
    return await db.scalar(query.execution_options(populate_existing=True))


async def reference(db: AsyncSession, payment_id: str) -> tuple[str, str] | None:
    """回调不能信任请求中的店铺信息，先按服务端生成的商户单号查原订单。"""
    query = (
        select(Order.shop, Order.id)
        .join(Payment, Payment.order_id == Order.id)
        .where(Payment.id == payment_id)
    )
    row = (await db.execute(query)).one_or_none()
    return (row[0], row[1]) if row else None


async def payment(db: AsyncSession, order_id: str, payment_id: str | None = None) -> Payment | None:
    """默认只找当前未关闭尝试，旧请求可按具体支付编号追查，不可串用新尝试。"""
    query = select(Payment).where(Payment.order_id == order_id)
    if payment_id:
        query = query.where(Payment.id == payment_id)
    else:
        query = query.where(Payment.status != "CLOSED")
    return await db.scalar(query.execution_options(populate_existing=True))


async def charge(db: AsyncSession, transaction: str) -> Charge | None:
    """通过微信流水全局去重，避免平台重复通知或跨单误记。"""
    return await db.scalar(select(Charge).where(Charge.transaction_id == transaction))


async def needs_review(db: AsyncSession, order_id: str) -> bool:
    """存在无法自动归属的实收款时，不允许继续支付、发货或自动退款。"""
    query = select(Charge.id).where(Charge.order_id == order_id, Charge.needs_review.is_(True))
    return await db.scalar(query) is not None


async def ticket_page(
    db: AsyncSession, shop: str, status: str | None, offset: int, limit: int
) -> tuple[list[Ticket], int]:
    """只加载当前页需要解密的工单，避免其他页的留言进入应用进程。"""
    ids = select(Ticket.id).where(Ticket.shop == shop)
    if status:
        ids = ids.where(Ticket.status == status)
    ordering = (Ticket.created_at.desc(), Ticket.id)
    page = page_query(Ticket, ids.order_by(*ordering), offset, limit)
    columns = load_only(
        Ticket.id,
        Ticket.order_id,
        Ticket.sku_id,
        Ticket.kind,
        Ticket.status,
        Ticket.return_requested,
        Ticket.return_quantity,
        Ticket.refund_cents,
        Ticket.refund_verified,
        Ticket.description_secret,
        Ticket.reply_secret,
        Ticket.created_at,
        raiseload=True,
    )
    return await page_records(db, page.options(columns).order_by(*ordering))


async def tickets(
    db: AsyncSession, shop: str, *, order_id: str, status: str | None = None
) -> list[Ticket]:
    """仅取单笔订单详情所需的关联工单，运营全店检索另走数据库分页。"""
    query = select(Ticket).where(Ticket.shop == shop, Ticket.order_id == order_id)
    if status:
        query = query.where(Ticket.status == status)
    return list(await db.scalars(query.order_by(Ticket.created_at.desc(), Ticket.id)))


async def ticket(db: AsyncSession, shop: str, ticket_id: str) -> Ticket | None:
    """工单详情在获得订单锁后需要重读，避免已处理的旧快照覆盖新状态。"""
    query = (
        select(Ticket)
        .where(Ticket.id == ticket_id, Ticket.shop == shop)
        .execution_options(populate_existing=True)
    )
    return await db.scalar(query)


async def refund(db: AsyncSession, payment_id: str) -> Refund | None:
    """优先核实唯一未决款。已核实的末笔只供重复查证直接返回。"""
    return await db.scalar(
        select(Refund)
        .where(Refund.payment_id == payment_id)
        .order_by(Refund.verified, Refund.created_at.desc(), Refund.id)
        .limit(1)
        .execution_options(populate_existing=True)
    )


async def attempted(db: AsyncSession, order_id: str) -> bool:
    """任何支付尝试（含已关闭）都可能收到迟到款，禁止调整原交易金额。"""
    return (
        await db.scalar(select(Payment.id).where(Payment.order_id == order_id).limit(1)) is not None
    )


async def receipts(db: AsyncSession, order_id: str) -> list[ReturnReceipt]:
    """在原单锁下汇总所有历史实收，不限工单申请顺序。"""
    return list(await db.scalars(select(ReturnReceipt).where(ReturnReceipt.order_id == order_id)))


async def confirmed_cents(db: AsyncSession, payment_id: str) -> int:
    """核账直接累加本支付已核实的退款，不单独依赖订单摘要。"""
    return int(
        await db.scalar(
            select(func.sum(Refund.amount_cents)).where(
                Refund.payment_id == payment_id, Refund.verified
            )
        )
        or 0
    )
