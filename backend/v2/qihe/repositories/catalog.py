"""店铺商品查询和批次库存条件更新。所有库存写入先按商品 ID 排序加锁。"""

from collections.abc import Collection
from datetime import date

from sqlalchemy import Select, and_, exists, false, func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload, load_only, selectinload

from qihe.core.publication import ARTWORK, COMMON_FIELDS, DEPARTMENT_FIELDS, WHITESPACE
from qihe.models.catalog import Batch as Batch
from qihe.models.catalog import Product as Product
from qihe.models.catalog import Sku as Sku
from qihe.models.orders import Allocation as Allocation
from qihe.models.orders import Order
from qihe.repositories.base import insert, page_query, page_records


def listed_ids(shop: str, departments: Collection[str]) -> Select[str]:
    """按当前店铺允许展示的类目检查商品资料，SQL 和单品复核读取同一套必填字段。"""
    eligible = []
    for department, fields in DEPARTMENT_FIELDS.items():
        if department in departments:
            eligible.append(
                and_(
                    Product.department == department,
                    *(func.btrim(getattr(Product, key), WHITESPACE) != "" for key in fields),
                )
            )
    return select(Product.id).where(
        Product.shop == shop,
        Product.published.is_(True),
        Product.image_key.in_(ARTWORK),
        Product.skus.any(),
        or_(false(), *eligible),
        *(func.btrim(getattr(Product, key), WHITESPACE) != "" for key in COMMON_FIELDS),
    )


def _search(
    ids: Select[str], department: str | None, keyword: str, offset: int, limit: int
) -> Select[Product, int]:
    """在已获准的范围内按字面子串检索，百分号、下划线和反斜线都不扩展为匹配规则。"""
    if department:
        ids = ids.where(Product.department == department)
    text = keyword.strip()
    if "\x00" in text:
        # PostgreSQL 文本不可能包含 NUL，避免把这样的查询词传给驱动导致编码错误。
        ids = ids.where(false())
    elif text:
        content = func.lower(Product.title + " " + Product.subtitle)
        ids = ids.where(func.strpos(content, func.lower(text)) > 0)
    ordering = (Product.position, Product.id)
    return page_query(Product, ids.order_by(*ordering), offset, limit).order_by(*ordering)


async def public_page(
    db: AsyncSession,
    shop: str,
    departments: Collection[str],
    department: str | None,
    keyword: str,
    offset: int,
    limit: int,
    cutoff: date,
) -> tuple[list[tuple[Product, int, bool]], int]:
    """货架只取当页卡片字段。价签看全部规格，库存看可售批次，二者不互相过滤。"""
    page = _search(listed_ids(shop, departments), department, keyword, offset, limit)
    columns = load_only(
        Product.id,
        Product.title,
        Product.subtitle,
        Product.image_key,
        Product.department,
        raiseload=True,
    )
    lowest = select(func.min(Sku.price_cents)).where(Sku.product_id == Product.id).scalar_subquery()
    in_stock = exists(
        select(Sku.id)
        .join(Batch, Batch.sku_id == Sku.id)
        .where(
            Sku.product_id == Product.id,
            Batch.recalled.is_(False),
            Batch.expires_on > cutoff,
            Batch.physical > Batch.locked,
        )
    )
    rows = (await db.execute(page.options(columns).add_columns(lowest, in_stock))).all()
    return [(row, price, available) for row, _, price, available in rows if row is not None], rows[
        0
    ][1]


async def admin_page(
    db: AsyncSession,
    shop: str,
    department: str | None,
    keyword: str,
    offset: int,
    limit: int,
) -> tuple[list[Product], int]:
    """先分页商品主键，再在一句 SQL 内加载当页规格、批次，避免锁整店和跨查询混读库存。"""
    ids = select(Product.id).where(Product.shop == shop)
    page = _search(ids, department, keyword, offset, limit)
    info = load_only(
        Product.id,
        Product.department,
        Product.title,
        Product.subtitle,
        Product.image_key,
        Product.description,
        Product.warning,
        Product.approval_no,
        Product.manufacturer,
        Product.instructions,
        Product.return_policy,
        Product.max_per_order,
        Product.published,
        Product.revision,
        raiseload=True,
    )
    skus = joinedload(Product.skus).load_only(Sku.id, Sku.label, Sku.price_cents, raiseload=True)
    batches = skus.joinedload(Sku.batches).load_only(
        Batch.id,
        Batch.lot_no,
        Batch.expires_on,
        Batch.physical,
        Batch.locked,
        Batch.recalled,
        raiseload=True,
    )
    return await page_records(db, page.options(info, batches))


async def products(
    db: AsyncSession,
    shop: str,
    *,
    sku_ids: Collection[str] | None = None,
    product_id: str | None = None,
    batch_id: str | None = None,
    editing: bool = False,
) -> list[Product]:
    """主商品行作为并发入口，固定顺序加锁后批量读规格和批次，避免混合读取更新前后数据。"""
    query = select(Product).where(Product.shop == shop)
    if sku_ids is not None:
        query = query.where(Product.skus.any(Sku.id.in_(sku_ids)))
    if product_id is not None:
        query = query.where(Product.id == product_id)
    if batch_id is not None:
        query = query.where(Product.skus.any(Sku.batches.any(Batch.id == batch_id)))
    query = (
        query.order_by(Product.id)
        .with_for_update(read=not editing)
        .options(selectinload(Product.skus).selectinload(Sku.batches))
        .execution_options(populate_existing=True)
    )
    return list(await db.scalars(query))


async def reserve(
    db: AsyncSession, order_id: str, batch_id: str, quantity: int, cutoff: date
) -> bool:
    """再次以 SQL 校验批次和剩余库存，只有成功锁定才写分配明细。"""
    change = (
        update(Batch)
        .where(
            Batch.id == batch_id,
            Batch.recalled.is_(False),
            Batch.expires_on > cutoff,
            Batch.physical - Batch.locked >= quantity,
        )
        .values(locked=Batch.locked + quantity)
        .returning(Batch.id)
    )
    if await db.scalar(change) is None:
        return False
    await insert(db, Allocation(order_id=order_id, batch_id=batch_id, quantity=quantity))
    return True


async def allocations(db: AsyncSession, order_id: str) -> list[Allocation]:
    """以稳定顺序读取原分配。上层先锁订单、再按商品顺序加锁，最后处理批次。"""
    query = select(Allocation).where(Allocation.order_id == order_id).order_by(Allocation.batch_id)
    return list(await db.scalars(query))


async def finish(db: AsyncSession, item: Allocation, shipping: bool, cutoff: date) -> bool:
    """只转移一次 RESERVED。出库扣在库和锁定，释放不增加实物，也不解除召回。"""
    action = "SHIPPED" if shipping else "RELEASED"
    transition = (
        update(Allocation)
        .where(Allocation.id == item.id, Allocation.state == "RESERVED")
        .values(state=action)
        .returning(Allocation.id)
    )
    if await db.scalar(transition) is None:
        return False
    change = (
        update(Batch)
        .where(Batch.id == item.batch_id, Batch.locked >= item.quantity)
        .values(locked=Batch.locked - item.quantity)
    )
    if shipping:
        change = change.where(
            Batch.recalled.is_(False), Batch.expires_on > cutoff, Batch.physical >= item.quantity
        ).values(physical=Batch.physical - item.quantity)
    return await db.scalar(change.returning(Batch.id)) is not None


async def trace(db: AsyncSession, shop: str, batch_id: str) -> list[str]:
    """召回追溯保留已交付记录和未履约占用，排除从未出库的已释放行。"""
    query = (
        select(Order.id)
        .join(Allocation, Allocation.order_id == Order.id)
        .where(Order.shop == shop, Allocation.batch_id == batch_id, Allocation.state != "RELEASED")
        .order_by(Order.id)
    )
    return list(await db.scalars(query))
