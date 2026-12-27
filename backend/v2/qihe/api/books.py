"""经营统计和单店资金核对，时间口径统一为东八区自然日。"""

from datetime import date
from typing import Annotated

from fastapi import APIRouter
from pydantic import BeforeValidator

from qihe.api.dependencies import Admin, Page
from qihe.schemas.books import BookEntry, ReportResponse, StatementCreate, StatementResponse
from qihe.schemas.common import PageResponse, Success
from qihe.services import books

router = APIRouter(prefix="/admin")
# 查询和提交使用同一日历校验，避免时间戳被解释为其他记账日。
BusinessDay = Annotated[date, BeforeValidator(StatementCreate.day_only)]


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
