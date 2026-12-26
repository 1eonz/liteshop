"""本店统计与脱敏审计数据，面向运营工作台读取。"""

from uuid import UUID

from qihe.core.errors import conflict
from qihe.repositories import catalog as stock
from qihe.repositories import funds, identity, orders
from qihe.schemas.catalog import DashboardResponse
from qihe.schemas.common import PageResponse, PaginationQuery
from qihe.schemas.orders import AuditEntry
from qihe.services import catalog
from qihe.services.context import Work


async def summary(work: Work) -> DashboardResponse:
    """已付款金额剔除完成退款的订单；低库存按在售规格剩余不超过 5 件统计。"""
    rows = await orders.orders(work.db, work.store.code)
    products = await stock.products(work.db, work.store.code)
    active = [p for p in products if catalog.visible(work, p, age_required=False)]
    paid = sum(row.total_cents for row in rows if row.payment_status in ("SUCCESS", "REFUNDING"))
    if paid > 2147483647:
        raise conflict("汇总金额超过当前报表范围")
    return DashboardResponse(
        pending_shipment=sum(
            row.status == "PAID" and row.payment_status == "SUCCESS" for row in rows
        ),
        open_tickets=len(await funds.tickets(work.db, work.store.code, status="OPEN")),
        low_stock=sum(catalog.available(sku) <= 5 for product in active for sku in product.skus),
        paid_cents=paid,
        order_count=len(rows),
        active_products=len(active),
    )


async def list_audit(work: Work, page: PaginationQuery) -> PageResponse[AuditEntry]:
    """不输出账号、买家身份、受限明细、操作参数和客服正文。"""
    rows = await identity.audit_log(work.db, work.store.code)
    return page.slice(
        [
            AuditEntry(
                id=row.id,
                action=row.action,
                resource_id=row.resource,
                created_at=row.created_at,
                request_id=UUID(row.request_id),
            )
            for row in rows
        ]
    )
