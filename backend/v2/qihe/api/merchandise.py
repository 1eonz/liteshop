"""店铺分类和商品建档。库存与上下架继续使用既有运营接口。"""

from fastapi import APIRouter

from qihe.api.dependencies import Admin, Identifier
from qihe.schemas.catalog import (
    AdminProductResponse,
    CategoryCreate,
    CategoryListResponse,
    CategoryResponse,
    CategoryUpdate,
    ProductArchiveUpdate,
    ProductCreate,
    ProductDraftUpdate,
)
from qihe.schemas.common import Success
from qihe.services import merchandise

router = APIRouter(prefix="/admin")


@router.get("/categories", operation_id="listAdminCategories")
async def categories(work: Admin) -> Success[CategoryListResponse]:
    """读取本店可维护的全部展示分类。"""
    return work.success(await merchandise.groups(work))


@router.post("/categories", operation_id="createCategory")
async def create_category(work: Admin, body: CategoryCreate) -> Success[CategoryResponse]:
    """新增指定监管类目下的有效分类。"""
    return work.success(await merchandise.add_group(work, body))


@router.put("/categories/{categoryId}", operation_id="updateCategory")
async def update_category(
    work: Admin, categoryId: Identifier, body: CategoryUpdate
) -> Success[CategoryResponse]:
    """按版本编辑分类或停用空分类。"""
    return work.success(await merchandise.change_group(work, categoryId, body))


@router.post("/products", operation_id="createProduct")
async def create_product(work: Admin, body: ProductCreate) -> Success[AdminProductResponse]:
    """新建商品草稿和首批规格。"""
    return work.success(await merchandise.create(work, body))


@router.put("/products/{productId}/draft", operation_id="updateProductDraft")
async def update_draft(
    work: Admin, productId: Identifier, body: ProductDraftUpdate
) -> Success[AdminProductResponse]:
    """整份替换当前下架商品资料。"""
    return work.success(await merchandise.update(work, productId, body))


@router.put("/products/{productId}/archive", operation_id="archiveProduct")
async def archive_product(
    work: Admin, productId: Identifier, body: ProductArchiveUpdate
) -> Success[AdminProductResponse]:
    """归档或恢复，仅调整可维护状态。"""
    return work.success(await merchandise.archive(work, productId, body))
