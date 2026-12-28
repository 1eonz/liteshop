"""分类与下架商品维护。营业范围、上架复核与实物批次分别由 shops、inventory 负责。"""

from qihe.core.errors import conflict, invalid, missing
from qihe.core.publication import DEPARTMENT_FIELDS, plain
from qihe.repositories import artwork
from qihe.repositories import catalog as repo
from qihe.repositories.base import insert
from qihe.schemas.catalog import (
    AdminProductResponse,
    CategoryCreate,
    CategoryListResponse,
    CategoryResponse,
    CategoryUpdate,
    ProductArchiveUpdate,
    ProductCreate,
    ProductDraftUpdate,
    SkuDraft,
)
from qihe.services import catalog
from qihe.services.context import Work


async def groups(work: Work) -> CategoryListResponse:
    """运营人员查看本店所有展示分类，含停用和待开通的类目。"""
    return CategoryListResponse(
        items=[
            catalog.category_detail(row) for row in await repo.categories(work.db, work.store.code)
        ]
    )


def find_group(rows: list[repo.Category], category_id: str) -> repo.Category:
    """本店清单外的分类不区分跨店与不存在。"""
    for row in rows:
        if row.id == category_id:
            return row
    raise missing()


def validate_group(
    rows: list[repo.Category], department: str, name: str, *, exclude: str = ""
) -> str:
    """同店同监管大类下的在用名称不重复，空白差异和英文字母大小写不可绕过。"""
    value = plain(name, "name")
    if any(
        row.active
        and row.department == department
        and row.id != exclude
        and row.name.casefold() == value.casefold()
        for row in rows
    ):
        raise conflict("本类目已存在同名分类")
    return value


async def add_group(work: Work, body: CategoryCreate) -> CategoryResponse:
    """分类数量与名称校验在同一门店独占锁内完成，防止并发首次创建穿透。"""
    old = await work.intent("createCategory", body)
    rows = await repo.categories(work.db, work.store.code)
    if old:
        return catalog.category_detail(find_group(rows, old.resource))
    if len(rows) >= 100:
        raise conflict("本店展示分类已达上限")
    name = validate_group(rows, body.department, body.name)
    row = await insert(
        work.db,
        repo.Category(
            shop=work.store.code, name=name, department=body.department, position=body.position
        ),
    )
    await work.record("createCategory", row.id, body, change=f"新增 {row.department} 展示分类")
    return catalog.category_detail(row)


async def change_group(work: Work, category_id: str, body: CategoryUpdate) -> CategoryResponse:
    """停用不改变商品监管属性；仍被非归档商品引用时须先整理商品。"""
    old = await work.intent("updateCategory", body, category_id)
    rows = await repo.categories(work.db, work.store.code)
    row = find_group(rows, category_id)
    if old:
        return catalog.category_detail(row)
    if row.revision != body.revision:
        raise conflict()
    if not body.active and await repo.category_in_use(work.db, work.store.code, category_id):
        raise conflict("请先移出本分类的非归档商品")
    row.name = (
        validate_group(rows, row.department, body.name, exclude=category_id)
        if body.active
        else plain(body.name, "name")
    )
    row.position = body.position
    row.active = body.active
    row.revision += 1
    await work.record(
        "updateCategory", row.id, body, category_id, change=f"调整分类，版本 {row.revision}"
    )
    return catalog.category_detail(row)


async def check_category(work: Work, category_id: str, department: str) -> None:
    """允许无展示分类。传入分类时要求同店、启用且监管类目一致。"""
    if not category_id:
        return
    row = find_group(await repo.categories(work.db, work.store.code), category_id)
    if not row.active or row.department != department:
        raise conflict("请选择同类目下的有效分类")


async def load(work: Work, product_id: str) -> repo.Product:
    """只读取并锁定本店单一商品，回执也从这里重新读取最新状态。"""
    rows = await repo.products(work.db, work.store.code, product_id=product_id, editing=True)
    if not rows:
        raise missing()
    return rows[0]


async def assign(work: Work, product: repo.Product, body: ProductCreate) -> None:
    """按监管类目核对资料和图片。禁止在用于展示的文字中夹带外链、脚本或任意网页内容。"""
    if body.department != product.department:
        raise invalid("department")
    await check_category(work, body.category_id, body.department)
    product.image_data = None
    if body.image_key not in work.artwork.get(body.department, frozenset()):
        image = await artwork.current(work.db, work.store.code, body.image_key)
        if not image or image.department != body.department:
            raise invalid("imageKey")
        product.image_data = image.image_data
    product.category_id = body.category_id or None
    product.image_key = body.image_key
    product.title = plain(body.title, "title")
    product.subtitle = plain(body.subtitle, "subtitle")
    product.description = plain(body.description, "description")
    product.return_policy = plain(body.return_policy, "returnPolicy")
    product.max_per_order = body.max_per_order
    product.editor_id = work.actor
    # 审核条件与目录一致。非药品不可借审批信息或药品说明进行宣传。
    required = DEPARTMENT_FIELDS[body.department]
    product.warning = plain(body.warning, "warning", optional="warning" not in required)
    product.approval_no = plain(
        body.approval_no, "approvalNo", optional="approval_no" not in required
    )
    product.manufacturer = plain(
        body.manufacturer, "manufacturer", optional="manufacturer" not in required
    )
    product.instructions = plain(
        body.instructions, "instructions", optional="instructions" not in required
    )
    if body.department != "OTC" and (product.approval_no or product.instructions):
        raise invalid("approvalNo")


async def edit_skus(work: Work, product: repo.Product, entries: list[SkuDraft]) -> None:
    """保留原规格编号。已入库或购物车引用的规格不能删除或通过改名替换实物。"""
    original = {s.id: s for s in product.skus}
    retained = await repo.retained_skus(work.db, list(original)) if original else set()
    labels: set[str] = set()
    for position, entry in enumerate(entries):
        label = plain(entry.label, "label")
        if label.casefold() in labels:
            raise invalid("label")
        labels.add(label.casefold())
        if entry.id:
            if entry.id not in original:
                raise invalid("id")
            row = original.pop(entry.id)
            if row.id in retained and row.label != label:
                raise conflict("已有库存或购买记录的规格不能更名")
        else:
            row = repo.Sku(batches=[])
            product.skus.append(row)
        row.position = position
        row.label = label
        row.price_cents = entry.price_cents
        row.weight_grams = entry.weight_grams
        row.low_stock_threshold = entry.low_stock_threshold
    if original.keys() & retained:
        raise conflict("已有库存或购买记录的规格不能移除")
    for unused in original.values():
        await repo.remove_unused(work.db, unused)


async def create(work: Work, body: ProductCreate) -> AdminProductResponse:
    """只创建下架草稿，建品回执绑定原商店、操作员和整份草稿。"""
    old = await work.intent("createProduct", body)
    if old:
        return catalog.admin_detail(work, await load(work, old.resource))
    product = repo.Product(
        shop=work.store.code,
        department=body.department,
        published=False,
        skus=[],
        position=await repo.next_position(work.db, work.store.code),
    )
    await assign(work, product, body)
    await edit_skus(work, product, body.skus)
    await insert(work.db, product)
    await work.record(
        "createProduct",
        product.id,
        body,
        change=f"建立 {body.department} 草稿，{len(body.skus)} 个规格",
    )
    return catalog.admin_detail(work, product)


async def update(work: Work, product_id: str, body: ProductDraftUpdate) -> AdminProductResponse:
    """完整替换下架草稿，更新复核责任人与报价版本，原订单仍使用原有快照。"""
    old = await work.intent("updateProductDraft", body, product_id)
    row = await load(work, product_id)
    if old:
        return catalog.admin_detail(work, row)
    if row.revision != body.revision or row.archived or row.published:
        raise conflict("请确认最新版本且商品处于下架、未归档状态")
    await assign(work, row, body)
    await edit_skus(work, row, body.skus)
    row.revision += 1
    await work.record(
        "updateProductDraft", row.id, body, product_id, change=f"修改草稿，版本 {row.revision}"
    )
    return catalog.admin_detail(work, await load(work, row.id))


async def archive(work: Work, product_id: str, body: ProductArchiveUpdate) -> AdminProductResponse:
    """归档不删除任何批次和依据。原分类已停用时恢复到同监管类目下未分组状态。"""
    old = await work.intent("archiveProduct", body, product_id)
    row = await load(work, product_id)
    if old:
        return catalog.admin_detail(work, row)
    if row.published or row.revision != body.revision or row.archived == body.archived:
        raise conflict()
    if not body.archived and row.category_id:
        group = find_group(await repo.categories(work.db, work.store.code), row.category_id)
        if not group.active:
            row.category_id = None
    row.archived = body.archived
    row.revision += 1
    await work.record(
        "archiveProduct",
        row.id,
        body,
        product_id,
        change="归档商品" if body.archived else "恢复为下架商品",
    )
    return catalog.admin_detail(work, row)
