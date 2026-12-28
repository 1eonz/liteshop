"""仓配按工单核实实收。入库可售只由明确合格复入产生，资金核实由独立退款服务执行。"""

from collections import Counter

from qihe.core.errors import conflict, invalid, missing
from qihe.repositories import catalog as stock
from qihe.repositories import funds, orders
from qihe.repositories import ledger as repository
from qihe.repositories.base import insert
from qihe.schemas.fulfillment import ReturnInspection, ReturnItem, ReturnReceiptResponse
from qihe.services import catalog, channel_scope, ledger, order_views, return_amounts
from qihe.services.context import Work


async def receive(
    work: Work,
    order: orders.Order,
    items: list[ReturnItem],
    batch: stock.Batch,
    selected: catalog.Selection,
    policy: str | None,
    ticket_id: str,
) -> int:
    """待检数量不计入库存。只允许仓配明确核实原条款、现行资料和封签后复入日用品。"""
    total = sum(item.quantity for item in items)
    approved = sum(item.quantity for item in items if item.restock)
    # 一个批次允许多种实收状态，但每种库存动作只汇总一条流水，防止解包后重复记账。
    await ledger.record(work, "RETURN", batch.id, total, order.id, ticket_id=ticket_id)
    if total > approved:
        await ledger.record(
            work, "QUARANTINE", batch.id, total - approved, order.id, ticket_id=ticket_id
        )
    if not approved:
        return 0
    product = selected.product
    if (
        any(item.condition != "SEALED" and item.restock for item in items)
        or product.department != "DAILY"
        or not policy
        or product.return_policy != policy
        or not catalog.visible(work, product)
        or not catalog.usable(batch)
    ):
        raise conflict("只允许原条款有效、密封且资料和批次合格的日用品复入")
    if not await repository.restock(work.db, batch.id, approved):
        raise conflict("原批次状态已变化")
    product.revision += 1
    await ledger.record(work, "RESTOCK", batch.id, approved, order.id, ticket_id=ticket_id)
    return approved


async def check_items(
    work: Work, order: orders.Order, ticket: funds.Ticket, body: ReturnInspection
) -> int:
    """一规格可拆批，同批可按封签与处置拆分。累计件数不能超过原出库，本次实收必须匹配工单。"""
    lines = {line.sku_id: line for group in order_views.groups(order) for line in group.items}
    selections = await catalog.select_skus(work, list(lines), editing=True)
    if set(selections) != set(lines) or any(
        s.product.id != lines[key].product_id or s.product.department != lines[key].department
        for key, s in selections.items()
    ):
        raise conflict("原单商品或规格不完整")
    batches = {batch.id: batch for s in selections.values() for batch in s.sku.batches}
    allocations = await stock.allocations(work.db, order.id)
    requested: dict[tuple[str, str], list[ReturnItem]] = {}
    seen: set[tuple[str, str, str, bool]] = set()
    for item in body.items:
        key = (item.sku_id, item.lot_no, item.condition, item.restock)
        if key in seen:
            raise invalid("items")
        seen.add(key)
        requested.setdefault((item.sku_id, item.lot_no), []).append(item)
    prior = return_amounts.received(await funds.receipts(work.db, order.id))
    if not ticket.return_quantity and len(requested) != len(allocations):
        raise invalid("items")
    received: Counter[str] = Counter()
    restocked = 0
    for allocation in allocations:
        batch = batches.get(allocation.batch_id)
        if not batch or allocation.state != "SHIPPED":
            raise conflict("无法核对原出库批次")
        lot = (batch.sku_id, batch.lot_no)
        parts = requested.pop(lot, [])
        quantity = sum(part.quantity for part in parts)
        if quantity + prior.lots[lot] > allocation.quantity or (
            not ticket.return_quantity and quantity != allocation.quantity
        ):
            raise conflict("实收数量或批号与原出库不一致")
        if not parts:
            continue
        received[batch.sku_id] += quantity
        restocked += await receive(
            work,
            order,
            parts,
            batch,
            selections[batch.sku_id],
            lines[batch.sku_id].return_policy,
            ticket.id,
        )
    expected = (
        {ticket.sku_id: ticket.return_quantity}
        if ticket.return_quantity
        else {sku: line.quantity for sku, line in lines.items()}
    )
    if (
        requested
        or received != expected
        or received.total() != (ticket.return_quantity or order.item_count)
    ):
        raise conflict("实收与原单总数不符")
    return restocked


async def inspect(work: Work, ticket_id: str, body: ReturnInspection) -> ReturnReceiptResponse:
    """核实原单和最新工单状态后，一次提交清单、库存、处置与回执，不能触发退款。"""
    replay = await work.intent("inspectReturn", body, ticket_id)
    original = await funds.ticket(work.db, work.store.code, ticket_id)
    if not original or not original.return_requested:
        raise missing()
    order = await order_views.load(work, original.order_id, buyer=False)
    ticket = await funds.ticket(work.db, work.store.code, ticket_id)
    if (
        not ticket
        or ticket.order_id != order.id
        or ticket.kind != "REFUND"
        or not ticket.return_requested
    ):
        raise missing()
    channel_scope.require(work.runtime.config, order)
    receipt = ticket.inspection
    if replay:
        if not receipt or receipt.id != replay.resource or receipt.ticket_id != ticket.id:
            raise missing()
        return order_views.receipt(receipt)
    if (
        receipt
        or ticket.status != "OPEN"
        or order.status not in ("SHIPPED", "COMPLETED")
        or order.payment_status != "SUCCESS"
        or await funds.needs_review(work.db, order.id)
    ):
        raise conflict("请核对原单和实收状态")
    if not body.evidence.strip():
        raise invalid("evidence")
    if ticket.refund_cents != await return_amounts.quote(
        work, order, ticket.sku_id, ticket.return_quantity
    ):
        raise conflict("原单计价与申请金额不符")
    restocked = await check_items(work, order, ticket, body)
    count = ticket.return_quantity or order.item_count
    receipt = await insert(
        work.db,
        funds.ReturnReceipt(
            order_id=order.id,
            ticket_id=ticket_id,
            actor=work.actor,
            evidence_secret=work.security.seal(body.evidence.strip()),
            items=[item.model_dump() for item in body.items],
            received=count,
            restocked=restocked,
            quarantined=count - restocked,
        ),
    )
    await work.record(
        "inspectReturn",
        receipt.id,
        body,
        ticket_id,
        change=f"已实收 {receipt.received} 件，合格复入 {restocked} 件，隔离 {receipt.quarantined} 件",
    )
    return order_views.receipt(receipt)
