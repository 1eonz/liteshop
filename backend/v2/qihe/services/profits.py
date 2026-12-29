"""按成交日核对买家实付与成本。手工登记只增成本版本，不重写成交或支付流水。"""

from datetime import date, timedelta

from qihe.core.errors import conflict, invalid
from qihe.core.publication import plain
from qihe.repositories import profits as repo
from qihe.repositories.base import insert
from qihe.schemas.common import PaginationQuery, ResultResponse
from qihe.schemas.profits import CostUpdate, ProfitLine, ProfitResponse
from qihe.services import books, order_views
from qihe.services.context import Work


async def revise(work: Work, key: str, body: CostUpdate) -> ResultResponse:
    """同一订单所有成本共享独立修订号，防止两名财务互相覆盖核账结果。"""
    if await work.intent("updateOrderCosts", body, key):
        return ResultResponse()
    order = await order_views.load(work, key, buyer=False)
    if order.payment_status not in ("SUCCESS", "REFUNDING", "REFUNDED"):
        raise conflict("只能登记已核实收款的订单成本")
    if bool(body.sku_id) != (body.unit_cents is not None) or (
        body.shipping_cents is None and body.unit_cents is None
    ):
        raise invalid("unitCents")
    previous = await repo.latest(work.db, key)
    if body.revision != (previous.revision if previous else 1):
        raise conflict("订单成本已变更，请重新读取")
    costs = dict(previous.units) if previous else {}
    if body.unit_cents is not None:
        if not any(
            item.sku_id == body.sku_id
            for group in order_views.groups(order)
            for item in group.items
        ):
            raise invalid("skuId")
        costs[body.sku_id] = body.unit_cents
    shipping = body.shipping_cents
    if shipping is None and previous:
        shipping = previous.shipping_cents
    await insert(
        work.db,
        repo.OrderCost(
            order_id=key,
            actor_id=work.actor,
            revision=body.revision + 1,
            units=costs,
            shipping_cents=shipping,
            reason_secret=work.security.seal(plain(body.reason, "reason")),
        ),
    )
    await work.record(
        "updateOrderCosts", key, body, key, change=f"登记成本版本 {body.revision + 1}"
    )
    return ResultResponse()


async def report(
    work: Work, page: PaginationQuery, day: date, order_id: str | None, product_id: str | None
) -> ProfitResponse:
    """只汇总已核实收款，累计核实退款与原单不一致时拒绝输出误导性财务数字。"""
    start = books.start(day)
    rows = await repo.report(
        work.db,
        work.store.code,
        start,
        start + timedelta(days=1),
        order_id or "",
        product_id or "",
        page.offset,
        page.size,
    )
    totals = rows[0]
    if not totals["valid"]:
        raise conflict("收退款与原单明细不一致，请核对账目")
    lines = [
        ProfitLine.model_validate({field: row[field] for field in ProfitLine.model_fields})
        for row in rows
        if row["order_id"]
    ]
    return ProfitResponse.model_validate(
        {
            "list": lines,
            "total": totals["total"],
            "page": page.page,
            "size": page.size,
            "paid_cents": totals["paid"],
            "refunded_cents": totals["refunded"],
            "freight_cents": totals["freight_total"],
            "shipping_cents": totals["shipping_total"],
            "cost_cents": totals["cost_total"],
            "profit_cents": totals["profit"],
            "pending": totals["pending"],
        }
    )
