"""每次库存变更与实收处置共用一个台账入口，区分实物、占用和仅供追溯的件数。"""

from qihe.repositories import ledger
from qihe.schemas.common import PageResponse, PaginationQuery
from qihe.schemas.fulfillment import Movement, MovementResponse
from qihe.services.context import Work


async def record(
    work: Work,
    kind: Movement,
    batch_id: str,
    quantity: int,
    order_id: str | None = None,
    *,
    ticket_id: str | None = None,
) -> None:
    """实物只因入库、出库和合格复入发生增减，隔离和召回只记录涉及件数。"""
    physical = 0
    locked = 0
    if kind in ("RECEIVE", "RESTOCK"):
        physical = quantity
    elif kind == "SHIP":
        physical = -quantity
    if kind == "RESERVE":
        locked = quantity
    elif kind in ("RELEASE", "SHIP"):
        locked = -quantity
    await ledger.append(
        work.db,
        work.store.code,
        batch_id,
        order_id,
        str(work.request_id),
        kind,
        quantity,
        physical,
        locked,
        ticket_id=ticket_id,
    )


async def entries(
    work: Work, page: PaginationQuery, sku_id: str | None, order_id: str | None
) -> PageResponse[MovementResponse]:
    """按请求标识、变化量和结余供本店核对，非订单动作使用空引用。"""
    rows, total = await ledger.entries(
        work.db, work.store.code, sku_id, order_id, page.offset, page.size
    )
    items = [
        MovementResponse.model_validate(
            {field: getattr(row, field) for field in MovementResponse.model_fields}
            | {"order_id": row.order_id or ""}
        )
        for row in rows
    ]
    return page.response(items, total)
