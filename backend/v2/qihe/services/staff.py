"""店主维护本店团队，普通员工只能修改本人的登录口令。授权变更、撤销令牌和回执原子提交。"""

from typing import cast

from qihe.core.errors import conflict, forbidden, invalid, missing
from qihe.core.security import hash_password, verify_password
from qihe.repositories import identity as repo
from qihe.repositories import staff
from qihe.repositories.base import insert
from qihe.schemas.common import PageResponse, PaginationQuery, ResultResponse
from qihe.schemas.staff import (
    AccessResponse,
    PasswordUpdate,
    StaffCreate,
    StaffResponse,
    StaffRole,
    StaffUpdate,
)
from qihe.services.access import permissions
from qihe.services.context import Work


def access(work: Work) -> AccessResponse:
    """返回当前店号、店名和岗位的服务端权限，不接受客户端指定岗位。"""
    account = work.account
    assert account
    return AccessResponse(
        shop=work.store.code,
        shop_name=work.store.name,
        username=account.subject,
        position=cast(StaffRole, account.position),
        permissions=list(permissions(account)),
    )


def details(account: repo.Account) -> StaffResponse:
    """返回可编辑状态与并发版本，不向店主回显口令。"""
    return StaffResponse(
        id=account.id,
        username=account.subject,
        position=cast(StaffRole, account.position),
        active=account.active,
        revision=account.revision,
    )


async def members(work: Work, page: PaginationQuery) -> PageResponse[StaffResponse]:
    """按门店读取可管理的成员和当前店主。"""
    rows, total = await staff.staff_page(work.db, work.store.code, page.offset, page.size)
    return page.response([details(row) for row in rows], total)


async def create(work: Work, body: StaffCreate) -> StaffResponse:
    """同名账号仅在本店唯一；相同意图重放只读取现有账号，不重置口令。"""
    replay = await work.intent("createStaff", body)
    row = await repo.find_account(work.db, work.store.code, "ADMIN", body.username)
    if replay:
        if not row or row.id != replay.resource:
            raise missing()
        return details(row)
    if row:
        raise conflict("本店已使用该账号")
    row = await insert(
        work.db,
        repo.Account(
            shop=work.store.code,
            role="ADMIN",
            subject=body.username,
            position=body.position,
            password_hash=await hash_password(body.password),
        ),
    )
    await work.record("createStaff", row.id, body, change=f"新增员工，岗位 {body.position}")
    return details(row)


async def update(work: Work, staff_id: str, body: StaffUpdate) -> StaffResponse:
    """锁定门店后修改普通员工；每次授权变化连同全部旧会话一起提交。"""
    replay = await work.intent("updateStaff", body, staff_id)
    row = await staff.member(work.db, work.store.code, staff_id)
    if not row or not row.position:
        raise missing()
    if row.position == "OWNER" or row.id == work.actor:
        raise forbidden()
    if replay:
        return details(row)
    if row.revision != body.revision:
        raise conflict()
    change = f"岗位 {row.position} → {body.position}，" + ("启用" if body.active else "停用")
    if body.password:
        row.password_hash = await hash_password(body.password)
        change += "，已重置口令"
    row.active = body.active
    row.position = body.position
    row.revision += 1
    await staff.revoke(work.db, row)
    await work.record("updateStaff", row.id, body, staff_id, change=change)
    return details(row)


async def password(work: Work, body: PasswordUpdate) -> ResultResponse:
    """校验原密码后撤销包括本次在内的全部会话，断线时须以新口令重新登录。"""
    account = work.account
    assert account
    if await work.intent("changePassword", body):
        return ResultResponse()
    if body.current_password == body.new_password or not await verify_password(
        body.current_password, account.password_hash
    ):
        raise invalid("currentPassword")
    account.password_hash = await hash_password(body.new_password)
    account.revision += 1
    await staff.revoke(work.db, account)
    await work.record("changePassword", account.id, body, change="本人改密并撤销会话")
    return ResultResponse()
