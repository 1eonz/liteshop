"""按本店和东八区记账日取核实流水，报表只聚合必要列，不加载收件、微信账号或支付参数。"""

from dataclasses import dataclass
from datetime import date, datetime

from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from qihe.models.funds import Reconciliation as Reconciliation

# 申请时间不代表退款成功，升级前缺核实时刻的历史退款交人工核验，不能放入任意记账日。
POSTINGS = """
    SELECT 'CHARGE' as kind,c.payment_id as reference,c.transaction_id as channel_id,
           c.amount_cents,c.order_id,c.created_at as recorded_at,c.needs_review
      FROM charges c JOIN orders o ON o.id=c.order_id
     WHERE o.shop=:shop AND c.created_at>=:start_at AND c.created_at<:end_at
    UNION ALL
    SELECT 'REFUND',r.id,r.channel_id,r.amount_cents,p.order_id,r.verified_at,false
      FROM refunds r JOIN payments p ON p.id=r.payment_id JOIN orders o ON o.id=p.order_id
     WHERE o.shop=:shop AND r.verified AND r.channel_id IS NOT NULL
       AND r.verified_at>=:start_at AND r.verified_at<:end_at
    UNION ALL
    SELECT 'REFUND',r.id,r.channel_id,r.amount_cents,p.order_id,r.verified_at,false
      FROM late_refunds r JOIN payments p ON p.id=r.payment_id JOIN orders o ON o.id=p.order_id
     WHERE o.shop=:shop AND r.verified AND r.channel_id IS NOT NULL
       AND r.verified_at>=:start_at AND r.verified_at<:end_at
"""


@dataclass(frozen=True)
class Posting:
    """只包含授权财务核对方向、商户引用、渠道号、时间和金额所需字段。"""

    kind: str
    reference: str
    channel_id: str
    amount_cents: int
    order_id: str
    recorded_at: datetime
    needs_review: bool


async def journal(
    db: AsyncSession, shop: str, start_at: datetime, end_at: datetime, offset: int, limit: int
) -> tuple[list[Posting], int]:
    """同一语句分页和计数，越界页仍可核实总数。SQL 拼接项仅为上方静态语句。"""
    query = text(f"""
        WITH entries AS ({POSTINGS}), totals AS (SELECT count(*) AS total FROM entries)
        SELECT e.*,t.total FROM totals t LEFT JOIN (
            SELECT * FROM entries ORDER BY recorded_at DESC,kind,reference,channel_id LIMIT :amount OFFSET :start_row
        ) e ON TRUE ORDER BY recorded_at DESC,kind,reference,channel_id
    """)
    rows = (
        await db.execute(
            query,
            {
                "shop": shop,
                "start_at": start_at,
                "end_at": end_at,
                "amount": limit,
                "start_row": offset,
            },
        )
    ).all()
    return [Posting(*row[:-1]) for row in rows if row.kind is not None], rows[0].total


async def daily(
    db: AsyncSession, shop: str, start_at: datetime, end_at: datetime
) -> dict[date, tuple[int, int, int]]:
    """按核实时间聚合。额外到账需要复核，不当作正常销售，退款按实际核实时刻单列。"""
    query = text(f"""
        WITH entries AS ({POSTINGS})
        SELECT (recorded_at AT TIME ZONE 'Asia/Shanghai')::date AS day,
               count(DISTINCT order_id) FILTER (WHERE kind='CHARGE') AS orders,
               coalesce(sum(amount_cents) FILTER (WHERE kind='CHARGE'),0) AS paid,
               coalesce(sum(amount_cents) FILTER (WHERE kind='REFUND'),0) AS refunded
          FROM entries WHERE NOT needs_review GROUP BY day
    """)
    result = await db.execute(query, {"shop": shop, "start_at": start_at, "end_at": end_at})
    return {row.day: (row.orders, row.paid, row.refunded) for row in result}


async def products(
    db: AsyncSession, shop: str, start_at: datetime, end_at: datetime
) -> list[tuple[str, str, int, int]]:
    """以原成交明细扣减核实退回的件数，商品标题取最近仍有销量的成交快照。"""
    query = text("""
        WITH sold AS (
            SELECT o.id,o.groups,max(c.created_at) AS posted
              FROM orders o JOIN charges c ON c.order_id=o.id
             WHERE o.shop=:shop AND NOT c.needs_review AND o.payment_status IN ('SUCCESS','REFUNDING')
               AND o.status IN ('PAID','SHIPPED','COMPLETED')
               AND c.created_at>=:start_at AND c.created_at<:end_at GROUP BY o.id
        ), returned AS (
            SELECT t.order_id, t.sku_id, sum(t.return_quantity) AS units
              FROM tickets t JOIN sold s ON s.id=t.order_id
             WHERE t.refund_verified AND t.return_quantity>0 GROUP BY t.order_id,t.sku_id
        )
        SELECT item->>'productId' AS product_id,
               (array_agg(item->>'title' ORDER BY posted DESC,sold.id))[1] AS title,
               sum((item->>'quantity')::int - coalesce(r.units,0)) AS quantity,
               -- 与按件退回共用净额累计向下取整口径，保留尚未退给买家的尾分。
               sum(net.amount-floor(net.amount::numeric*coalesce(r.units,0)/(item->>'quantity')::int)) AS subtotal
          FROM sold CROSS JOIN LATERAL jsonb_array_elements(sold.groups) AS package
                    CROSS JOIN LATERAL jsonb_array_elements(package->'items') AS item
              CROSS JOIN LATERAL (SELECT (item->>'priceCents')::bigint*(item->>'quantity')::int
                    -coalesce((item->>'discountCents')::bigint,0) AS amount) AS net
              LEFT JOIN returned r ON r.order_id=sold.id AND r.sku_id=item->>'skuId'
             WHERE (item->>'quantity')::int>coalesce(r.units,0)
         GROUP BY product_id ORDER BY quantity DESC,subtotal DESC,product_id LIMIT 10
    """)
    result = await db.execute(query, {"shop": shop, "start_at": start_at, "end_at": end_at})
    return [(row.product_id, row.title, row.quantity, int(row.subtotal)) for row in result]


async def comparison(
    db: AsyncSession, shop: str, day: date, reference: str | None = None
) -> Reconciliation | None:
    """普通查询读取本店当日最近一期，幂等重放则只读取首次保存的那一份。"""
    query = select(Reconciliation).where(Reconciliation.shop == shop, Reconciliation.day == day)
    if reference:
        query = query.where(Reconciliation.id == reference)
    return await db.scalar(
        query.order_by(Reconciliation.created_at.desc(), Reconciliation.id).limit(1)
    )
