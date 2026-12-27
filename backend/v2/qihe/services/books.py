"""运营趋势与本店账单核对。资金比较只保留证据，绝不推进订单状态、出库或渠道退款。"""

import json
import re
from datetime import date, datetime, time, timedelta, timezone
from typing import cast

from qihe.core.errors import conflict, invalid, missing
from qihe.repositories import books
from qihe.repositories.base import insert, now
from qihe.schemas.books import (
    BookEntry,
    FundKind,
    FundMismatch,
    Reason,
    ReportDay,
    ReportProduct,
    ReportResponse,
    StatementCreate,
    StatementLine,
    StatementResponse,
)
from qihe.schemas.common import PageResponse, PaginationQuery
from qihe.services.context import Work

STORE_TIME = timezone(timedelta(hours=8))
LIMIT = 5000


def start(day: date) -> datetime:
    """按东八区本地午夜划日，拒绝首末年份以避免驱动转换 UTC 或计算次日时越界。"""
    if day.year in (1, 9999):
        raise invalid("day")
    return datetime.combine(day, time.min, STORE_TIME)


async def report(work: Work) -> ReportResponse:
    """最近七个自然日，缺失日期补零。销量不包含运费，不表示银行到账或可结算金额。"""
    today = now().astimezone(STORE_TIME).date()
    days = [today - timedelta(days=delta) for delta in range(6, -1, -1)]
    begin = start(days[0])
    end = start(today) + timedelta(days=1)
    stats = await books.daily(work.db, work.store.code, begin, end)
    trend = []
    for day in days:
        count, paid, refund = stats.get(day, (0, 0, 0))
        trend.append(ReportDay(day=day, order_count=count, paid_cents=paid, refund_cents=refund))
    ranking = await books.products(work.db, work.store.code, begin, end)
    return ReportResponse(
        days=trend,
        products=[
            ReportProduct(product_id=key, title=title, quantity=quantity, subtotal_cents=subtotal)
            for key, title, quantity, subtotal in ranking
        ],
    )


async def journal(work: Work, day: date, page: PaginationQuery) -> PageResponse[BookEntry]:
    """分页查看当日实际核实的账目，包含需要财务人工判断的异常收款。"""
    begin = start(day)
    rows, total = await books.journal(
        work.db, work.store.code, begin, begin + timedelta(days=1), page.offset, page.size
    )
    return page.response(
        [BookEntry.model_validate(row, from_attributes=True) for row in rows], total
    )


def index(entries: list[StatementLine]) -> dict[tuple[str, str], StatementLine]:
    """按方向和商户单号唯一索引，重复渠道流水也应中断整批，不能挑一条入账。"""
    seen: set[tuple[str, str]] = set()
    result: dict[tuple[str, str], StatementLine] = {}
    for item in entries:
        key = (item.kind, item.reference)
        sequence = (item.kind, item.channel_id)
        if (
            key in result
            or sequence in seen
            or any(
                not re.fullmatch(r"[a-zA-Z0-9_.-]+", value)
                for value in (item.channel_id, item.reference)
            )
        ):
            raise invalid("entries")
        seen.add(sequence)
        result[key] = item
    return result


def differences(
    rows: list[books.Posting], supplied: dict[tuple[str, str], StatementLine]
) -> tuple[int, list[FundMismatch]]:
    """逐笔核对，异常到账优先标记。缺失方向用空金额区分真实零值，额外收款不自动匹配原交易。"""
    results: list[FundMismatch] = []
    matched = 0
    for row in rows:
        line = supplied.pop((row.kind, row.reference), None)
        reason: Reason
        if row.needs_review:
            reason = "REVIEW"
        elif not line:
            reason = "LOCAL_ONLY"
        elif line.channel_id != row.channel_id:
            reason = "CHANNEL_ID"
        elif line.amount_cents != row.amount_cents:
            reason = "AMOUNT"
        else:
            matched += 1
            continue
        results.append(
            FundMismatch(
                kind=cast(FundKind, row.kind),
                reference=row.reference,
                reason=reason,
                local_cents=row.amount_cents,
                channel_cents=line.amount_cents if line else None,
            )
        )
    for item in supplied.values():
        results.append(
            FundMismatch(
                kind=item.kind,
                reference=item.reference,
                reason="CHANNEL_ONLY",
                local_cents=None,
                channel_cents=item.amount_cents,
            )
        )
    return matched, results


def summary(row: books.Reconciliation) -> StatementResponse:
    """只返回本店核账结果与差异，原始标准行密文和内部操作员信息不返回。"""
    return StatementResponse(
        id=row.id,
        day=row.day,
        created_at=row.created_at,
        matched=row.matched,
        local_count=row.local_count,
        channel_count=row.channel_count,
        differences=[FundMismatch.model_validate(item) for item in row.differences],
    )


async def latest(work: Work, day: date, reference: str | None = None) -> StatementResponse:
    """查询上次核对结果。没有核对记录与无差异有别。"""
    start(day)
    row = await books.comparison(work.db, work.store.code, day, reference)
    if not row:
        raise missing()
    return summary(row)


async def compare(work: Work, body: StatementCreate) -> StatementResponse:
    """核对日账时保留提交的标准行和同一时刻的本地依据，重放返回原结果，复查使用新意图号。"""
    previous = await work.intent("compareStatement", body)
    if previous:
        return await latest(work, body.day, previous.resource)
    supplied = index(body.entries)
    begin = start(body.day)
    rows, total = await books.journal(
        work.db, work.store.code, begin, begin + timedelta(days=1), 0, LIMIT
    )
    if total > LIMIT:
        raise conflict("本店当日账目超出整批核对范围，请人工核实")
    # 如原单有多笔到账，优先对正常流水，额外的异常到账不得夺走正常账的核对行。
    rows.sort(key=lambda row: row.needs_review)
    matched, issues = differences(rows, supplied)
    evidence = {
        "channel": body.model_dump(mode="json"),
        "local": [
            BookEntry.model_validate(row, from_attributes=True).model_dump(mode="json")
            for row in rows
        ],
    }
    row = await insert(
        work.db,
        books.Reconciliation(
            shop=work.store.code,
            actor=work.actor,
            day=body.day,
            matched=matched,
            local_count=total,
            channel_count=len(body.entries),
            differences=[item.model_dump() for item in issues],
            evidence_secret=work.security.seal(json.dumps(evidence, ensure_ascii=False)),
        ),
    )
    await work.record(
        "compareStatement",
        row.id,
        body,
        change=f"核对 {body.day}，匹配 {matched} 项，差异 {len(issues)} 项",
    )
    return summary(row)
