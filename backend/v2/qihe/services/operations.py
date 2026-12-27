"""本店统计与脱敏审计数据，面向运营工作台读取。"""

from uuid import UUID

from qihe.core.errors import conflict
from qihe.repositories import identity, operations
from qihe.schemas.catalog import DashboardResponse
from qihe.schemas.common import PageResponse, PaginationQuery
from qihe.schemas.orders import AuditEntry
from qihe.services import catalog
from qihe.services.context import Work


async def summary(work: Work) -> DashboardResponse:
    """已付款金额剔除完成退款的订单；低库存按在售规格独立的预警件数统计。"""
    metrics = await operations.metrics(
        work.db,
        work.store.code,
        catalog.departments(work, age_required=False),
        catalog.cutoff(),
        artwork=work.artwork,
    )
    if metrics.paid_cents > 2147483647:
        raise conflict("汇总金额超过当前报表范围")
    return DashboardResponse(
        pending_shipment=metrics.pending_shipment,
        open_tickets=metrics.open_tickets,
        low_stock=metrics.low_stock,
        paid_cents=metrics.paid_cents,
        order_count=metrics.order_count,
        active_products=metrics.active_products,
    )


async def list_audit(work: Work, page: PaginationQuery) -> PageResponse[AuditEntry]:
    """仅展示本店操作员和有限摘要，排除买家身份、受限明细、操作参数与客服正文。"""
    rows, total = await identity.audit_log(work.db, work.store.code, page.offset, page.size)
    return page.response(
        [
            AuditEntry(
                id=row.id,
                action=row.action,
                resource_id=row.resource,
                operator=row.operator,
                change=row.change,
                created_at=row.created_at,
                request_id=UUID(row.request_id),
            )
            for row in rows
        ],
        total,
    )
