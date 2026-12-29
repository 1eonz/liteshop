"""店铺商品查询和批次库存条件更新。所有库存写入先按商品 ID 排序加锁。"""

from collections.abc import Collection
from datetime import date

from sqlalchemy import Select, and_, case, exists, false, func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload, load_only, selectinload, with_expression

from qihe.core.publication import COMMON_FIELDS, DEPARTMENT_FIELDS, WHITESPACE
from qihe.models.catalog import Artwork
from qihe.models.catalog import Batch as Batch
from qihe.models.catalog import Category as Category
from qihe.models.catalog import Product as Product
from qihe.models.catalog import Sku as Sku
from qihe.models.checkout import CartLine
from qihe.models.orders import Allocation as Allocation
from qihe.models.orders import Order
from qihe.repositories.base import insert, page_query, page_records

# 目录只按已选中的商品键取图。键、营业店铺和监管类目必须同时匹配当前有效记录。
_ARTWORK_MATCH = and_(
    Artwork.id == Product.image_key,
    Artwork.shop == Product.shop,
    Artwork.department == Product.department,
    Artwork.active.is_(True),
)
_IMAGE_CONTENT = (
    select(Artwork.image_data).where(_ARTWORK_MATCH).correlate(Product).scalar_subquery()
)
_PRODUCT_IMAGE = with_expression(Product.image_data, _IMAGE_CONTENT)


def listed_ids(
    shop: str, departments: Collection[str], artwork: dict[str, frozenset[str]]
) -> Select[str]:
    """按当前店铺允许展示的类目检查商品资料，SQL 和单品复核读取同一套必填字段。"""
    eligible = []
    for department, fields in DEPARTMENT_FIELDS.items():
        if department in departments:
            eligible.append(
                and_(
                    Product.department == department,
                    or_(
                        Product.image_key.in_(artwork.get(department, frozenset())),
                        exists().where(_ARTWORK_MATCH),
                    ),
                    *(func.btrim(getattr(Product, key), WHITESPACE) != "" for key in fields),
                )
            )
    return select(Product.id).where(
        Product.shop == shop,
        Product.published.is_(True),
        Product.archived.is_(False),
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
    ordering = (Product.position, Product.id)
    if "\x00" in text:
        # PostgreSQL 文本不可能包含 NUL，避免把这样的查询词传给驱动导致编码错误。
        ids = ids.where(false())
    elif text:
        content = func.lower(Product.title + " " + Product.subtitle)
        needle = func.lower(text)
        ids = ids.where(func.strpos(content, needle) > 0)
        # 先在数据库内排序再截页，避免前端仅重排当前页。字面搜索不引入 LIKE 通配符。
        title = func.lower(Product.title)
        start = func.strpos(title, needle)
        rank = case((title == needle, 0), (start == 1, 1), (start > 1, 2), else_=3)
        return page_query(Product, ids.order_by(rank, *ordering), offset, limit).order_by(
            rank, *ordering
        )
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
    artwork: dict[str, frozenset[str]],
    category_id: str | None,
    known_images: frozenset[str],
) -> tuple[list[tuple[Product, int, bool]], int]:
    """货架只取当页卡片字段。价签看全部规格，库存看可售批次，二者不互相过滤。"""
    ids = listed_ids(shop, departments, artwork)
    if category_id:
        ids = ids.where(Product.category_id == category_id)
    page = _search(ids, department, keyword, offset, limit)
    columns = load_only(
        Product.id,
        Product.title,
        Product.subtitle,
        Product.image_key,
        Product.category_id,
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
    # 仅跳过日用品命中键的大字段读取。上面的 listed_ids 仍逐项核对图片归属及有效性，
    # 受限类目、未命中的新图以及未提供提示的旧客户端继续执行原始图片子查询。
    picture = _PRODUCT_IMAGE
    if known_images:
        known = and_(Product.department == "DAILY", Product.image_key.in_(known_images))
        picture = with_expression(Product.image_data, case((known, ""), else_=_IMAGE_CONTENT))
    rows = (await db.execute(page.options(columns, picture).add_columns(lowest, in_stock))).all()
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
    category_id: str | None,
    archived: bool,
    low_stock: bool,
    departments: Collection[str],
    cutoff: date,
    artwork: dict[str, frozenset[str]],
) -> tuple[list[Product], int]:
    """先分页商品主键，再在一句 SQL 内加载当页规格、批次，避免锁整店和跨查询混读库存。"""
    ids = select(Product.id).where(Product.shop == shop, Product.archived == archived)
    if category_id:
        ids = ids.where(Product.category_id == category_id)
    if low_stock:
        ids = ids.where(Product.id.in_(low_skus(shop, departments, cutoff, artwork)))
    page = _search(ids, department, keyword, offset, limit)
    info = load_only(
        Product.id,
        Product.department,
        Product.title,
        Product.subtitle,
        Product.image_key,
        Product.description,
        Product.category_id,
        Product.archived,
        Product.editor_id,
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
    skus = joinedload(Product.skus).load_only(
        Sku.id,
        Sku.label,
        Sku.price_cents,
        Sku.weight_grams,
        Sku.low_stock_threshold,
        raiseload=True,
    )
    batches = skus.joinedload(Sku.batches).load_only(
        Batch.id,
        Batch.lot_no,
        Batch.expires_on,
        Batch.physical,
        Batch.locked,
        Batch.recalled,
        raiseload=True,
    )
    return await page_records(db, page.options(info, batches, _PRODUCT_IMAGE))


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
        .options(_PRODUCT_IMAGE, selectinload(Product.skus).selectinload(Sku.batches))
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


def low_skus(
    shop: str, departments: Collection[str], cutoff: date, artwork: dict[str, frozenset[str]]
) -> Select[str]:
    """每个触发预警的规格返回一次商品编号。汇总按行计数，搜索用 IN 合并同一商品。"""
    active = listed_ids(shop, departments, artwork).subquery()
    # 必须在外连接条件中排除不可售批次，确保从未到货或全部召回的规格以零参与预警。
    return (
        select(Sku.product_id)
        .join(active, active.c.id == Sku.product_id)
        .outerjoin(
            Batch,
            and_(Batch.sku_id == Sku.id, Batch.recalled.is_(False), Batch.expires_on > cutoff),
        )
        .group_by(Sku.id)
        .having(
            func.coalesce(func.sum(Batch.physical - Batch.locked), 0) <= Sku.low_stock_threshold
        )
    )


async def categories(
    db: AsyncSession, shop: str, departments: Collection[str] | None = None
) -> list[Category]:
    """门店维护最多一百项；公开入口另按当前允许的类目和启用状态裁剪。"""
    query = select(Category).where(Category.shop == shop)
    if departments is not None:
        query = query.where(Category.active.is_(True), Category.department.in_(departments))
    return list(
        await db.scalars(query.order_by(Category.department, Category.position, Category.id))
    )


async def category_in_use(db: AsyncSession, shop: str, category_id: str) -> bool:
    """停用前查看同店非归档商品。包括尚未上架的草稿。"""
    return (
        await db.scalar(
            select(Product.id)
            .where(
                Product.shop == shop,
                Product.category_id == category_id,
                Product.archived.is_(False),
            )
            .limit(1)
        )
        is not None
    )


async def next_position(db: AsyncSession, shop: str) -> int:
    """建品在店铺维护锁内取下一展示顺序，不搬动历史商品。"""
    current = await db.scalar(select(func.max(Product.position)).where(Product.shop == shop))
    return 0 if current is None else current + 1


async def retained_skus(db: AsyncSession, ids: list[str]) -> set[str]:
    """查找店内已载入的规格哪些有购物行或批次。订单必须原子分配且分配永久保留批次。"""
    return set(
        await db.scalars(
            select(Sku.id).where(
                Sku.id.in_(ids),
                or_(
                    Sku.batches.any(), exists(select(CartLine.id).where(CartLine.sku_id == Sku.id))
                ),
            )
        )
    )


async def remove_unused(db: AsyncSession, sku: Sku) -> None:
    """只处理没有历史引用的草稿规格，持有商品更新锁时调用。"""
    await db.delete(sku)
