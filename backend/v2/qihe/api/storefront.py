"""公开店铺、登录、声明和商品检索接口。"""

from typing import Annotated

from fastapi import APIRouter, Query, Request

from qihe.api.dependencies import Authenticated, CategoryId, Identifier, Page, Public, Search
from qihe.core.errors import invalid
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

# 仅接收不可变的上传图键。12 个 36 字符的键和 11 个逗号共 443 字符。
KnownImages = Annotated[
    str | None,
    Query(min_length=36, max_length=443, pattern=r"^img_[a-f0-9]{32}(,img_[a-f0-9]{32}){0,11}$"),
]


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
    request: Request,
    work: Public,
    page: Page,
    department: Department | None = None,
    q: Search = "",
    categoryId: CategoryId = None,
    knownImages: KnownImages = None,
) -> Success[ProductsResponse]:
    """公开检索只接收一份可选的日用图片提示，未传时照常返回本页全部图片。"""
    # 标量参数默认取最后一个值。拒绝重复字段，避免不同 HTTP 客户端对同一请求理解不一。
    if len(request.query_params.getlist("knownImages")) > 1:
        raise invalid("knownImages")
    keys = frozenset(knownImages.split(",")) if knownImages else frozenset()
    return work.success(await catalog.search(work, page, department, q, categoryId, keys))


@router.get("/products/{productId}", operation_id="getProduct")
async def get_product(work: Public, productId: Identifier) -> Success[ProductResponse]:
    """读取商品资料和规格，隐藏不可见商品。"""
    return work.success(await catalog.detail(work, productId))
