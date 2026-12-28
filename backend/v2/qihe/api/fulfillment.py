"""仓配与运营调整接口。业务权限由 Admin 校验，单据归属和状态由服务复核。"""

from typing import Annotated

from fastapi import APIRouter, Query

from qihe.api.dependencies import Admin, Identifier, Page
from qihe.schemas.common import PageResponse, Success
from qihe.schemas.fulfillment import (
    FreightResponse,
    FreightUpdate,
    MovementResponse,
    OrderChange,
    ReturnInspection,
    ReturnReceiptResponse,
)
from qihe.schemas.orders import AdminOrderResponse
from qihe.services import adjustments, freight, ledger, returns

router = APIRouter(prefix="/admin")
FilterId = Annotated[str | None, Query(min_length=1, max_length=64)]


@router.get("/freight", operation_id="getFreight")
async def read_freight(work: Admin) -> Success[FreightResponse]:
    """返回本店现行配送费率。"""
    return work.success(freight.current(work))


@router.put("/freight", operation_id="updateFreight")
async def update_freight(work: Admin, body: FreightUpdate) -> Success[FreightResponse]:
    """按当前修订号完整替换本店配送配置。"""
    return work.success(await freight.update(work, body))


@router.get("/inventory-entries", operation_id="listInventory")
async def inventory_log(
    work: Admin, page: Page, skuId: FilterId = None, orderId: FilterId = None
) -> Success[PageResponse[MovementResponse]]:
    """按原单或规格追溯库存流水。"""
    return work.success(await ledger.entries(work, page, skuId, orderId))


@router.post("/orders/{orderId}/changes", operation_id="changeOrder")
async def change_order(
    work: Admin, orderId: Identifier, body: OrderChange
) -> Success[AdminOrderResponse]:
    """操作仅限本店原单的一次受控变更。"""
    return work.success(await adjustments.change(work, orderId, body))


@router.post("/tickets/{ticketId}/inspections", operation_id="inspectReturn")
async def inspect_return(
    work: Admin, ticketId: Identifier, body: ReturnInspection
) -> Success[ReturnReceiptResponse]:
    """按工单核实整单或指定规格的退回件数及各批次去向。"""
    return work.success(await returns.inspect(work, ticketId, body))
