"""本店运营入口，涉及的所有资源均需重新核实店铺归属。"""

from fastapi import APIRouter

from qihe.api.dependencies import Admin, CategoryId, Identifier, Page, Search
from qihe.schemas.catalog import (
    AdminProductResponse,
    DashboardResponse,
    ProductUpdate,
    RecallCreate,
    RecallResponse,
    StockCreate,
)
from qihe.schemas.common import Department, OrderStatus, PageResponse, Success, TicketStatus
from qihe.schemas.identity import AdminSettingsResponse, StoreSettings
from qihe.schemas.orders import (
    AdminOrderResponse,
    AuditEntry,
    OrderSummary,
    ShipmentCreate,
    TicketResponse,
    TicketUpdate,
)
from qihe.schemas.store_pages import StorePagesResponse, StorePagesUpdate
from qihe.services import (
    catalog,
    inventory,
    operations,
    orders,
    shipping,
    shops,
    store_pages,
    tickets,
)

router = APIRouter(prefix="/admin")


@router.get("/summary", operation_id="getSummary")
async def summary(work: Admin) -> Success[DashboardResponse]:
    """本店交易和库存汇总。"""
    return work.success(await operations.summary(work))


@router.get("/settings", operation_id="getSettings")
async def get_settings(work: Admin) -> Success[AdminSettingsResponse]:
    """显示核准上限、当前经营开关和生效首页。"""
    return work.success(await shops.settings(work))


@router.put("/settings", operation_id="updateSettings")
async def update_settings(work: Admin, body: StoreSettings) -> Success[AdminSettingsResponse]:
    """基于当前版本调整开关和药师状态。"""
    return work.success(await shops.update(work, body))


@router.get("/store-pages", operation_id="getStorePages")
async def get_store_pages(work: Admin) -> Success[StorePagesResponse]:
    """只有当店获准运营人员可读取全部方案和上一版快照。"""
    return work.success(await store_pages.read(work))


@router.put("/store-pages", operation_id="updateStorePages")
async def update_store_pages(work: Admin, body: StorePagesUpdate) -> Success[StorePagesResponse]:
    """按独立装修修订号提交一次操作，幂等重放返回本店最新状态。"""
    return work.success(await store_pages.update(work, body))


@router.get("/products", operation_id="listAdminProducts")
async def products(
    work: Admin,
    page: Page,
    department: Department | None = None,
    q: Search = "",
    categoryId: CategoryId = None,
    archived: bool = False,
    lowStock: bool = False,
) -> Success[PageResponse[AdminProductResponse]]:
    """运营商品与规格批次列表。"""
    return work.success(
        await catalog.admin_search(work, page, department, q, categoryId, archived, lowStock)
    )


@router.put("/products/{productId}", operation_id="updateProduct")
async def publish(
    work: Admin, productId: Identifier, body: ProductUpdate
) -> Success[AdminProductResponse]:
    """版本匹配后调整商品上架状态。"""
    return work.success(await inventory.publish(work, productId, body))


@router.post("/skus/{skuId}/batches", operation_id="addBatch")
async def add_batch(
    work: Admin, skuId: Identifier, body: StockCreate
) -> Success[AdminProductResponse]:
    """登记独立进货批次。"""
    return work.success(await inventory.add_batch(work, skuId, body))


@router.post("/batches/{batchId}/recalls", operation_id="recallBatch")
async def recall(work: Admin, batchId: Identifier, body: RecallCreate) -> Success[RecallResponse]:
    """冻结批次并关联受影响订单。"""
    return work.success(await inventory.recall(work, batchId, body))


@router.get("/orders", operation_id="listAdminOrders")
async def list_orders(
    work: Admin, page: Page, status: OrderStatus | None = None
) -> Success[PageResponse[OrderSummary]]:
    """本店订单摘要列表。"""
    return work.success(await orders.list_orders(work, page, status, admin=True))


@router.get("/orders/{orderId}", operation_id="getAdminOrder")
async def get_order(work: Admin, orderId: Identifier) -> Success[AdminOrderResponse]:
    """按发货条件提供仓配资料。"""
    return work.success(await orders.admin_get(work, orderId))


@router.post("/orders/{orderId}/shipments", operation_id="shipOrder")
async def ship_order(
    work: Admin, orderId: Identifier, body: ShipmentCreate
) -> Success[AdminOrderResponse]:
    """核对所有履约组后一次性出库。"""
    return work.success(await shipping.ship(work, orderId, body))


@router.post("/orders/{orderId}/shipping-checks", operation_id="checkShipping")
async def check_shipping(work: Admin, orderId: Identifier) -> Success[AdminOrderResponse]:
    """补偿物流上报，不再次扣库存。"""
    return work.success(await shipping.check_shipping(work, orderId))


@router.get("/tickets", operation_id="listTickets")
async def list_tickets(
    work: Admin, page: Page, status: TicketStatus | None = None
) -> Success[PageResponse[TicketResponse]]:
    """按状态查询本店工单。"""
    return work.success(await tickets.list_tickets(work, page, status))


@router.put("/tickets/{ticketId}", operation_id="replyTicket")
async def reply_ticket(
    work: Admin, ticketId: Identifier, body: TicketUpdate
) -> Success[TicketResponse]:
    """答复工单或按原单核实本次应退金额后执行退款。"""
    return work.success(await tickets.reply(work, ticketId, body))


@router.get("/audit-logs", operation_id="listAudit")
async def list_audit(work: Admin, page: Page) -> Success[PageResponse[AuditEntry]]:
    """查看本店脱敏操作记录。"""
    return work.success(await operations.list_audit(work, page))
