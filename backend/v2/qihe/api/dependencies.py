"""按契约解析店铺、会话、请求意图和分页，业务函数只接受已核实的工作单元。"""

from collections.abc import AsyncIterator
from typing import Annotated, cast

from fastapi import Depends, Header, Path, Query, Request

from qihe.core.errors import forbidden, invalid, unauthorized
from qihe.schemas.common import PaginationQuery
from qihe.services.access import require
from qihe.services.context import Runtime, Work, unit
from qihe.services.identity import verify_age

# 路径参数保持契约原名，所有不透明主键的长度上限一致。
Identifier = Annotated[str, Path(min_length=1, max_length=64)]
Search = Annotated[str, Query(max_length=64)]
CategoryId = Annotated[str | None, Query(min_length=1, max_length=64)]
ShopCode = Annotated[
    str, Header(alias="X-Shop-Code", min_length=1, max_length=40, pattern="^[a-z0-9-]+$")
]


def runtime(request: Request) -> Runtime:
    """从当前应用读取独立的运行环境，测试进程不能串用演示连接。"""
    return cast(Runtime, request.app.state.runtime)


async def current(
    request: Request,
    shop: ShopCode = "qihe",
    age: Annotated[str | None, Header(alias="X-Age-Pass", min_length=1)] = None,
) -> AsyncIterator[Work]:
    """写入先核实请求 UUID，再认证主体与短时声明；路由返回后、HTTP 发送前才提交。"""
    action = request.scope["route"].operation_id
    writing = request.method != "GET"
    if writing and not request.state.valid_intent:
        raise invalid("X-Request-Id")
    # 先于会话行锁取得店铺独占锁，串行少量资质、岗位、分类与费率调整。
    # 交易请求持共享锁；员工改密与停用不会穿过一个正在完成的写事务。
    editing = action in {
        "updateSettings",
        # 同店排他锁覆盖装修的首次插入与后续比较修订号，避免并发发布覆盖另一人的草稿。
        "updateStorePages",
        "updateStoreProfile",
        "createStaff",
        "updateStaff",
        "changePassword",
        "createCategory",
        "updateCategory",
        "createProduct",
        "updateProductDraft",
        "archiveProduct",
        "archiveArtwork",
        # 批量召回先隔离本店履约写入，再查受影响订单，避免反向取得订单外键锁。
        "recallBatch",
        "updateFreight",
        # 档案停用、首笔入库与分仓盘点共享同店排他锁，先于商品行锁取得。
        "updateSupply",
        "createPurchase",
        "updatePurchase",
        "createStockMove",
        # 入会、退会、领券与店内交易互斥，避免核实收款时读取不同版本的入会状态。
        "updateMembership",
    }
    async with unit(runtime(request), shop, request.state.request_id, editing) as work:
        auth = request.headers.get("authorization")
        if auth is not None and action not in ("login", "adminLogin"):
            scheme, _, token = auth.partition(" ")
            if scheme.lower() != "bearer" or not token:
                raise unauthorized()
            session_id = work.security.session(token, shop)
            await work.authorize(session_id, writing, allow_revoked=action == "logout")
            request.state.user_id = work.actor
        await verify_age(work, age)
        yield work


Public = Annotated[Work, Depends(current, scope="function")]


def authenticated(work: Public) -> Work:
    """受保护接口必须由有效业务会话调用。"""
    if work.account is None:
        raise unauthorized()
    return work


Authenticated = Annotated[Work, Depends(authenticated, scope="function")]


def buyer(work: Authenticated) -> Work:
    """管理员身份不能代替买家下单或查看未授权地址。"""
    if not work.account or work.account.role != "BUYER":
        raise forbidden()
    return work


def admin(work: Authenticated, request: Request) -> Work:
    """按本次声明的操作名授权，禁止通过直达资源绕过前端菜单。"""
    require(work.account, request.scope["route"].operation_id)
    return work


def pagination(
    page: Annotated[int, Query(ge=1)] = 1, size: Annotated[int, Query(ge=1, le=100)] = 20
) -> PaginationQuery:
    """越界页返回空列表，非法范围在入口拒绝。"""
    return PaginationQuery(page=page, size=size)


Buyer = Annotated[Work, Depends(buyer, scope="function")]
Admin = Annotated[Work, Depends(admin, scope="function")]
Page = Annotated[PaginationQuery, Depends(pagination)]
