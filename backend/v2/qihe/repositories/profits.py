"""以本店正常收款为起点一次查询订单行、成本与退货信息。查询不加载收件地址与售后原文。"""

from datetime import datetime

from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from qihe.models.profits import OrderCost as OrderCost


async def latest(db: AsyncSession, order_id: str) -> OrderCost | None:
    """按调用方已锁定的本店原单取最高成本版本，旧修订只用于事后复核。"""
    return await db.scalar(
        select(OrderCost)
        .where(OrderCost.order_id == order_id)
        .order_by(OrderCost.revision.desc())
        .limit(1)
    )


# 先圈定收款日再展开原单分组，避免按当前 SKU 名称或仓库售价改写成交事实。
# 仅核销已获退款的工单实收件数。整单退款的退回件数由支付终态直接确定。
_REPORT = text("""
WITH sold AS (
    SELECT o.id,o.number,o.groups,o.payment_status,o.item_count,o.total_cents,o.refunded_cents,
           max(c.created_at) AS paid_at
    FROM orders o JOIN charges c ON c.order_id=o.id
    WHERE o.shop=:shop AND NOT c.needs_review AND o.payment_status IN ('SUCCESS','REFUNDING','REFUNDED')
      AND c.created_at>=:start AND c.created_at<:stop
      AND (:order_id='' OR o.id=:order_id)
    GROUP BY o.id
), returns AS (
    SELECT r.order_id, entry->>'skuId' AS sku_id,entry->>'lotNo' AS lot_no,
           sum((entry->>'quantity')::int) AS returned
    FROM return_receipts r JOIN sold s ON s.id=r.order_id
    JOIN tickets t ON t.id=r.ticket_id AND t.refund_verified
    CROSS JOIN LATERAL jsonb_array_elements(r.items) AS entry
    GROUP BY r.order_id,entry->>'skuId',entry->>'lotNo'
), batches_used AS (
    SELECT a.order_id,b.sku_id,a.quantity-coalesce(r.returned,0) AS kept,
           coalesce(r.returned,0) AS returned,p.unit_cents
    FROM allocations a JOIN sold s ON s.id=a.order_id JOIN batches b ON b.id=a.batch_id
    LEFT JOIN purchases p ON p.batch_id=b.id AND p.shop=:shop
    LEFT JOIN returns r ON r.order_id=a.order_id AND r.sku_id=b.sku_id AND r.lot_no=b.lot_no
    WHERE a.state IN ('RESERVED','SHIPPED')
), batch_cost AS (
    SELECT order_id,sku_id,sum(returned) AS returned,sum(kept) AS kept,
        CASE WHEN bool_and(kept=0 OR unit_cents IS NOT NULL) AND min(kept)>=0
             THEN sum(kept*coalesce(unit_cents,0)) END AS amount
    FROM batches_used GROUP BY order_id,sku_id
), lines AS (
    SELECT s.id AS order_id,s.number AS order_no,s.paid_at,s.item_count,s.total_cents,
           s.refunded_cents AS expected_refund,g.seq AS pack,i.seq AS line,
           (g.data->>'freightCents')::bigint AS freight,
           i.data->>'productId' AS product_id,i.data->>'skuId' AS sku_id,
           i.data->>'title' AS title,i.data->>'skuLabel' AS sku_label,
           (i.data->>'quantity')::int AS quantity,(i.data->>'priceCents')::bigint AS price,
           coalesce((i.data->>'discountCents')::bigint,0) AS discount,
           CASE WHEN s.payment_status='REFUNDED' THEN (i.data->>'quantity')::int
                ELSE coalesce(bc.returned,0) END AS returned,
           bc.amount,bc.kept,coalesce(oc.revision,1) AS revision,oc.shipping_cents::bigint AS shipping,
           (oc.units->>(i.data->>'skuId'))::bigint AS unit_cents
    FROM sold s
    LEFT JOIN LATERAL (SELECT * FROM order_costs WHERE order_id=s.id ORDER BY revision DESC LIMIT 1) oc ON true
    CROSS JOIN LATERAL jsonb_array_elements(s.groups) WITH ORDINALITY AS g(data,seq)
    CROSS JOIN LATERAL jsonb_array_elements(g.data->'items') WITH ORDINALITY AS i(data,seq)
    LEFT JOIN batch_cost bc ON bc.order_id=s.id AND bc.sku_id=i.data->>'skuId'
), weights AS (
    SELECT *, sum(quantity) OVER (PARTITION BY order_id,pack) AS pack_qty,
        bool_and(quantity=returned) OVER (PARTITION BY order_id,pack) AS completed,
        sum(quantity) OVER (PARTITION BY order_id,pack ORDER BY line) AS pack_end,
        sum(quantity) OVER (PARTITION BY order_id ORDER BY pack,line) AS order_end
    FROM lines
), allocated AS (
    -- 用前后累计份额之差分配尾分；筛选商品必须在本步骤之后，不能改变分摊的分母。
    SELECT *,
      freight*pack_end/pack_qty-freight*(pack_end-quantity)/pack_qty AS freight_cents,
      shipping*order_end/item_count-shipping*(order_end-quantity)/item_count AS shipping_cents,
      CASE WHEN quantity=returned THEN 0
           WHEN unit_cents IS NOT NULL THEN unit_cents*(quantity-returned)
           WHEN kept=quantity-returned THEN amount END AS cost_cents
    FROM weights
), gross AS (
    SELECT *,price*quantity-discount+freight_cents AS paid_cents,
           floor((price*quantity-discount)::numeric*returned/quantity)+CASE WHEN completed THEN freight_cents ELSE 0 END AS refunded_cents
    FROM allocated
), filtered AS (
    SELECT *,paid_cents-refunded_cents-shipping_cents-cost_cents AS profit_cents,
           sum(paid_cents) OVER (PARTITION BY order_id)=total_cents
           AND sum(refunded_cents) OVER (PARTITION BY order_id)=expected_refund AS balanced
    FROM gross
), visible AS (
    SELECT * FROM filtered WHERE :product_id='' OR product_id=:product_id
), totals AS (
    SELECT count(*) AS total,coalesce(sum(paid_cents),0) AS paid,coalesce(sum(refunded_cents),0) AS refunded,
           coalesce(sum(freight_cents),0) AS freight_total,
           CASE WHEN count(shipping_cents)=count(*) THEN coalesce(sum(shipping_cents),0) END AS shipping_total,
           CASE WHEN count(cost_cents)=count(*) THEN coalesce(sum(cost_cents),0) END AS cost_total,
           CASE WHEN count(profit_cents)=count(*) THEN coalesce(sum(profit_cents),0) END AS profit,
           count(*)-count(profit_cents) AS pending,coalesce(bool_and(balanced),true) AS valid
    FROM visible
)
SELECT t.*,p.order_id,p.order_no,p.paid_at,p.sku_id,p.product_id,p.title,p.sku_label,p.quantity,
       p.returned,p.unit_cents,p.revision,p.paid_cents,p.refunded_cents,p.freight_cents,p.shipping_cents,
       p.cost_cents,p.profit_cents
FROM totals t LEFT JOIN LATERAL (
    SELECT * FROM visible ORDER BY paid_at DESC,order_id,pack,line OFFSET :offset LIMIT :limit
) p ON true ORDER BY p.paid_at DESC,p.order_id,p.pack,p.line
""")


async def report(
    db: AsyncSession,
    shop: str,
    start: datetime,
    stop: datetime,
    order_id: str,
    product_id: str,
    offset: int,
    limit: int,
) -> list[dict[str, object]]:
    """先合计再分页，超过最后一页也返回一行汇总占位。"""
    params = {
        "shop": shop,
        "start": start,
        "stop": stop,
        "order_id": order_id,
        "product_id": product_id,
        "offset": offset,
        "limit": limit,
    }
    return [dict(row) for row in (await db.execute(_REPORT, params)).mappings()]
