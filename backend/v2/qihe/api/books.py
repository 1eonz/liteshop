"""经营统计和单店资金核对，时间口径统一为东八区自然日。"""

from datetime import date
from typing import Annotated

from fastapi import APIRouter
from pydantic import BeforeValidator

from qihe.api.dependencies import Admin, CategoryId, Identifier, Page
from qihe.schemas.books import BookEntry, ReportResponse, StatementCreate, StatementResponse
from qihe.schemas.common import PageResponse, ResultResponse, Success
from qihe.schemas.profits import CostUpdate, ProfitResponse
from qihe.services import books, profits

router = APIRouter(prefix="/admin")
# 查询和提交使用同一日历校验，避免时间戳被解释为其他记账日。
BusinessDay = Annotated[date, BeforeValidator(StatementCreate.day_only)]


@router.get("/reports/profit", operation_id="getProfitReport")
async def profit(
    work: Admin,
    day: BusinessDay,
    page: Page,
    orderId: CategoryId = None,
    productId: CategoryId = None,
) -> Success[ProfitResponse]:
    """在本店财务权限下按收款日核对商品和订单毛利。"""
    return work.success(await profits.report(work, page, day, orderId, productId))


@router.put("/orders/{orderId}/costs", operation_id="updateOrderCosts")
async def costs(work: Admin, orderId: Identifier, body: CostUpdate) -> Success[ResultResponse]:
    """登记实际物流支出或商品单价，不改变原单或客户应付款。"""
    return work.success(await profits.revise(work, orderId, body))


@router.get("/reports/sales", operation_id="getSalesReport")
async def report(work: Admin) -> Success[ReportResponse]:
    """最近七天的日统计和商品排行。"""
    return work.success(await books.report(work))


@router.get("/funds", operation_id="listFunds")
async def list_funds(work: Admin, page: Page, day: BusinessDay) -> Success[PageResponse[BookEntry]]:
    """查看本店核实流水。"""
    return work.success(await books.journal(work, day, page))


@router.post("/reconciliations", operation_id="compareStatement")
async def compare(work: Admin, body: StatementCreate) -> Success[StatementResponse]:
    """用门店完整标准行核对账目，结果只供复核。"""
    return work.success(await books.compare(work, body))


@router.get("/reconciliations", operation_id="getStatement")
async def latest(work: Admin, day: BusinessDay) -> Success[StatementResponse]:
    """重看指定日期的最近一次比对结果。"""
    return work.success(await books.latest(work, day))
