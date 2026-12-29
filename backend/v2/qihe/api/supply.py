"""本店采购、仓库与分仓流水，统一使用已核验的后台会话及写请求标识。"""

from typing import Annotated

from fastapi import APIRouter, Query

from qihe.api.dependencies import Admin, Identifier, Page
from qihe.schemas.common import PageResponse, Success
from qihe.schemas.supply import (
    PurchaseCreate,
    PurchaseResponse,
    PurchaseUpdate,
    StockMove,
    StockMoveCreate,
    StockMovesResponse,
    SupplyResponse,
    SupplyUpdate,
)
from qihe.services import purchases, stock_moves, supply

router = APIRouter(prefix="/admin")


@router.get("/supply", operation_id="getSupply")
async def get_supply(work: Admin) -> Success[SupplyResponse]:
    """看本店可用仓库与当前岗位可阅的供应商档案。"""
    return work.success(await supply.read(work))


@router.put("/supply", operation_id="updateSupply")
async def update_supply(work: Admin, body: SupplyUpdate) -> Success[SupplyResponse]:
    """创建、编辑或停用供应商或仓库。"""
    return work.success(await supply.update(work, body))


@router.get("/purchases", operation_id="listPurchases")
async def list_purchases(work: Admin, page: Page) -> Success[PageResponse[PurchaseResponse]]:
    """读取本店采购单和当前收退状态。"""
    return work.success(await purchases.purchases(work, page))


@router.post("/purchases", operation_id="createPurchase")
async def create_purchase(work: Admin, body: PurchaseCreate) -> Success[PurchaseResponse]:
    """以本店有效供应商和规格创建采购单。"""
    return work.success(await purchases.create(work, body))


@router.put("/purchases/{purchaseId}", operation_id="updatePurchase")
async def update_purchase(
    work: Admin, purchaseId: Identifier, body: PurchaseUpdate
) -> Success[PurchaseResponse]:
    """按原单执行入库、取消或采购退货。"""
    return work.success(await purchases.update(work, purchaseId, body))


@router.get("/stock-moves", operation_id="listStockMoves")
async def list_stock_moves(
    work: Admin, page: Page, batchId: Annotated[str, Query(min_length=1, max_length=64)]
) -> Success[StockMovesResponse]:
    """查询一个批次的各仓结余和流转明细。"""
    return work.success(await stock_moves.history(work, batchId, page))


@router.post("/stock-moves", operation_id="createStockMove")
async def create_stock_move(work: Admin, body: StockMoveCreate) -> Success[StockMove]:
    """以最近确认的实物数盘点或调拨原批次。"""
    return work.success(await stock_moves.move(work, body))
