"""只查询当前店铺的统计值，避免汇总时把订单快照、工单正文和整店批次载入应用。"""

from collections.abc import Collection
from dataclasses import dataclass
from datetime import date

from sqlalchemy import and_, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from qihe.models.catalog import Batch, Sku
from qihe.models.funds import Ticket
from qihe.models.orders import Order
from qihe.repositories.catalog import listed_ids


@dataclass(frozen=True)
class Metrics:
    """同一数据库快照内的计数和整数分合计，金额范围由服务层按外部契约复核。"""

    order_count: int
    pending_shipment: int
    paid_cents: int
    open_tickets: int
    active_products: int
    low_stock: int


async def metrics(
    db: AsyncSession, shop: str, departments: Collection[str], cutoff: date, threshold: int
) -> Metrics:
    """聚合有效商品下的可售库存、工单和订单；单条语句避免并发发货时混读不同时间的状态。"""
    active = listed_ids(shop, departments).cte("active")
    # 有效批次的限制放在连接条件里，零批次或只剩召回、临期批次的规格也要按零库存告警。
    low_skus = (
        select(Sku.id)
        .join(active, active.c.id == Sku.product_id)
        .outerjoin(
            Batch,
            and_(Batch.sku_id == Sku.id, Batch.recalled.is_(False), Batch.expires_on > cutoff),
        )
        .group_by(Sku.id)
        .having(func.coalesce(func.sum(Batch.physical - Batch.locked), 0) <= threshold)
        .subquery()
    )
    waiting = and_(Order.status == "PAID", Order.payment_status == "SUCCESS")
    paid = func.sum(Order.total_cents).filter(Order.payment_status.in_(("SUCCESS", "REFUNDING")))
    tickets = select(func.count(Ticket.id)).where(Ticket.shop == shop, Ticket.status == "OPEN")
    query = select(
        func.count(Order.id),
        func.count(Order.id).filter(waiting),
        func.coalesce(paid, 0),
        tickets.scalar_subquery(),
        select(func.count()).select_from(active).scalar_subquery(),
        select(func.count()).select_from(low_skus).scalar_subquery(),
    ).where(Order.shop == shop)
    row = (await db.execute(query)).one()
    return Metrics(*row)
