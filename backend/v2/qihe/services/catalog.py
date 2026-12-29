"""店铺可见性、货架资料和规格库存。买家入口与交易复核共用这些判定。"""

from dataclasses import dataclass
from datetime import date, timedelta, timezone
from typing import cast

from qihe.core.errors import conflict, missing
from qihe.core.publication import COMMON_FIELDS, DEPARTMENT_FIELDS
from qihe.repositories import catalog as repo
from qihe.repositories.base import now
from qihe.schemas.catalog import (
    AdminProductResponse,
    AdminSku,
    CategoryResponse,
    ProductInfo,
    ProductResponse,
    ProductsResponse,
    ProductSummary,
    Sku,
    StockBatch,
)
from qihe.schemas.common import Department, PageResponse, PaginationQuery
from qihe.services.context import Work
from qihe.services.shops import enabled

# 演示采用统一 30 天临期保护期；以门店所在的东八区营业日计算，边界日同样停售。
NEAR_EXPIRY_DAYS = 30


def cutoff() -> date:
    """返回不可销售的最晚到期日，带时区换日后自动生效。"""
    return now().astimezone(timezone(timedelta(hours=8))).date() + timedelta(days=NEAR_EXPIRY_DAYS)


def usable(batch: repo.Batch) -> bool:
    """库存资格独立于剩余数量，已锁定的本单仍能通过发货复核。"""
    return not batch.recalled and batch.expires_on > cutoff()


def available(sku: repo.Sku) -> int:
    """可售件数只来自有效批次，绝不把其他订单锁定的数量计入。"""
    return sum(batch.physical - batch.locked for batch in sku.batches if usable(batch))


def documented(work: Work, product: repo.Product) -> bool:
    """缺少对应审核资料或图片既未随包核准也不是本店类目有效上传图时不发布。"""
    packaged = product.image_key in work.artwork.get(product.department, frozenset())
    if not product.skus or not (packaged or product.image_data):
        return False
    fields = DEPARTMENT_FIELDS.get(product.department)
    return fields is not None and all(
        getattr(product, name).strip() for name in (*COMMON_FIELDS, *fields)
    )


def departments(work: Work, *, age_required: bool = True) -> set[str]:
    """先按本店资质、开关和临时声明确定可展示类目，药师离岗只影响交易。"""
    return {
        name
        for name in DEPARTMENT_FIELDS
        if enabled(work, name) and (name != "PRIVATE" or not age_required or work.age_confirmed)
    }


def visible(work: Work, product: repo.Product, *, age_required: bool = True) -> bool:
    """店铺、资料、发布或年龄条件缺一时，不能通过检索、直链或重放获得明细。"""
    if (
        product.archived
        or not product.published
        or not enabled(work, product.department)
        or not documented(work, product)
    ):
        return False
    return product.department != "PRIVATE" or not age_required or work.age_confirmed


def held(work: Work, product: repo.Product, *, age_required: bool = True) -> str:
    """药师离岗允许查看合规展示，但阻断对应购买、支付和出库。"""
    if not visible(work, product, age_required=age_required):
        return "商品暂不可用，请检查本店服务范围或重新确认"
    if product.department == "OTC" and not work.store.pharmacist_on_duty:
        return "药师暂不在岗，请稍后再试"
    return ""


@dataclass(frozen=True)
class Selection:
    """单个规格及其所属商品，避免把规格数量上限误当商品上限。"""

    product: repo.Product
    sku: repo.Sku

    def check(self, work: Work, quantity: int, total: int) -> None:
        """按商品汇总所有规格限制数量，并分别校验本规格可用库存。"""
        if not visible(work, self.product):
            raise missing()
        reason = held(work, self.product)
        if reason:
            raise conflict(reason)
        if total > self.product.max_per_order:
            raise conflict("已超过该商品单笔可购数量")
        if quantity > available(self.sku):
            raise conflict("可售库存不足，请调整数量")


async def select_skus(work: Work, ids: list[str], *, editing: bool = False) -> dict[str, Selection]:
    """只从本店载入商品，按服务要求锁住规格所属的商品行。"""
    products = await repo.products(work.db, work.store.code, sku_ids=ids, editing=editing)
    return {
        sku.id: Selection(product, sku)
        for product in products
        for sku in product.skus
        if sku.id in ids
    }


def summary(work: Work, product: repo.Product, admin: bool = False) -> ProductSummary:
    """价签取全部规格的最低单价，是否可售单独判断。"""
    return ProductSummary(
        id=product.id,
        department=cast(Department, product.department),
        title=product.title,
        subtitle=product.subtitle,
        image_key=product.image_key,
        image_data=product.image_data,
        category_id=product.category_id or "",
        price_cents=min((s.price_cents for s in product.skus), default=0),
        available=not held(work, product, age_required=not admin)
        and any(available(s) for s in product.skus),
    )


def _info(work: Work, product: repo.Product, admin: bool = False) -> ProductInfo:
    """公开审核信息不含库存流水，非药品字段统一为空。"""
    return ProductInfo(
        **summary(work, product, admin).model_dump(),
        description=product.description,
        warning=product.warning,
        approval_no=product.approval_no,
        manufacturer=product.manufacturer,
        instructions=product.instructions,
        return_policy=product.return_policy,
        max_per_order=product.max_per_order,
    )


def admin_detail(work: Work, product: repo.Product) -> AdminProductResponse:
    """管理员可追查过期和召回批次，不将其计入可售数量。"""
    skus = []
    for sku in product.skus:
        batches = [
            StockBatch(
                id=b.id,
                lot_no=b.lot_no,
                expires_on=b.expires_on,
                physical=b.physical,
                locked=b.locked,
                recalled=b.recalled,
            )
            for b in sku.batches
        ]
        skus.append(
            AdminSku(
                id=sku.id,
                label=sku.label,
                price_cents=sku.price_cents,
                available_stock=available(sku),
                batches=batches,
                weight_grams=sku.weight_grams,
                low_stock_threshold=sku.low_stock_threshold,
            )
        )
    return AdminProductResponse(
        **_info(work, product, True).model_dump(),
        skus=skus,
        revision=product.revision,
        published=product.published,
        archived=product.archived,
        requires_other_reviewer=product.department != "DAILY" and product.editor_id == work.actor,
    )


async def detail(work: Work, product_id: str) -> ProductResponse:
    """不可见状态与不存在使用同一返回，不附带标题、图片等线索。"""
    products = await repo.products(work.db, work.store.code, product_id=product_id)
    if not products or not visible(work, products[0]):
        raise missing()
    product = products[0]
    skus = [
        Sku(id=s.id, label=s.label, price_cents=s.price_cents, available_stock=available(s))
        for s in product.skus
    ]
    return ProductResponse(**_info(work, product).model_dump(), skus=skus)


def category_detail(row: repo.Category) -> CategoryResponse:
    """管理与买家共用分类输出，查询范围由各入口限制。"""
    return CategoryResponse(
        id=row.id,
        name=row.name,
        department=cast(Department, row.department),
        position=row.position,
        revision=row.revision,
        active=row.active,
    )


async def search(
    work: Work,
    page: PaginationQuery,
    department: Department | None,
    q: str,
    category_id: str | None,
    known_images: frozenset[str],
) -> ProductsResponse:
    """先按本次门店与声明核对可见类目，图片提示仅影响列表的图片内容。"""
    visible_names = departments(work)
    values, total = await repo.public_page(
        work.db,
        work.store.code,
        visible_names,
        department,
        q,
        page.offset,
        page.size,
        cutoff(),
        work.artwork,
        category_id,
        known_images,
    )
    items = [
        ProductSummary(
            id=p.id,
            department=cast(Department, p.department),
            title=p.title,
            subtitle=p.subtitle,
            image_key=p.image_key,
            image_data=p.image_data,
            category_id=p.category_id or "",
            price_cents=price,
            available=in_stock and (p.department != "OTC" or work.store.pharmacist_on_duty),
        )
        for p, price, in_stock in values
    ]
    names = visible_names if not department else visible_names.intersection({department})
    categories = await repo.categories(work.db, work.store.code, names)
    return ProductsResponse(
        page=page.page,
        size=page.size,
        total=total,
        list=items,
        categories=[category_detail(row) for row in categories],
    )


async def admin_search(
    work: Work,
    page: PaginationQuery,
    department: Department | None,
    q: str,
    category_id: str | None,
    archived: bool,
    low_stock: bool,
) -> PageResponse[AdminProductResponse]:
    """后台同时列出已下架商品，便于核实和恢复。"""
    values, total = await repo.admin_page(
        work.db,
        work.store.code,
        department,
        q,
        page.offset,
        page.size,
        category_id,
        archived,
        low_stock,
        departments(work, age_required=False),
        cutoff(),
        work.artwork,
    )
    return page.response([admin_detail(work, p) for p in values], total)
