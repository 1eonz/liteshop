"""公开店铺、登录、声明和商品检索接口。"""

from fastapi import APIRouter

from qihe.api.dependencies import Authenticated, CategoryId, Identifier, Page, Public, Search
from qihe.schemas.catalog import ProductResponse, ProductsResponse
from qihe.schemas.common import Department, ResultResponse, Success
from qihe.schemas.identity import (
    AdminSessionCreate,
    AgeConfirmationCreate,
    AgePassResponse,
    SessionCreate,
    SessionResponse,
    ShopResponse,
)
from qihe.services import catalog, identity, shops

router = APIRouter()


@router.get("/shop", operation_id="getShop")
async def get_shop(work: Public) -> Success[ShopResponse]:
    """当前店铺的公开服务范围、公示和已经发布的首页。"""
    return work.success(await shops.public(work))


@router.post("/age-confirmations", operation_id="confirmAge")
async def confirm_age(work: Public, body: AgeConfirmationCreate) -> Success[AgePassResponse]:
    """声明只对本店和当前购买身份有效。"""
    return work.success(await identity.confirm(work, body))


@router.post("/sessions", operation_id="login")
async def login(work: Public, body: SessionCreate) -> Success[SessionResponse]:
    """交换微信登录凭据或本地随机设备标识。"""
    return work.success(await identity.login(work, body))


@router.post("/admin/sessions", operation_id="adminLogin")
async def admin_login(work: Public, body: AdminSessionCreate) -> Success[SessionResponse]:
    """验证当前店铺独立的运营账号。"""
    return work.success(await identity.login(work, body))


@router.delete("/sessions/current", operation_id="logout")
async def logout(work: Authenticated) -> Success[ResultResponse]:
    """注销当前买家或商家会话。"""
    return work.success(await identity.logout(work))


@router.get("/products", operation_id="listProducts")
async def list_products(
    work: Public,
    page: Page,
    department: Department | None = None,
    q: Search = "",
    categoryId: CategoryId = None,
) -> Success[ProductsResponse]:
    """公开检索仅在当前可见范围内匹配。"""
    return work.success(await catalog.search(work, page, department, q, categoryId))


@router.get("/products/{productId}", operation_id="getProduct")
async def get_product(work: Public, productId: Identifier) -> Success[ProductResponse]:
    """读取商品资料和规格，隐藏不可见商品。"""
    return work.success(await catalog.detail(work, productId))
