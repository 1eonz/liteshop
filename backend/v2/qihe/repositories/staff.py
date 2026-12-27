"""同店成员读写与会话撤销。店铺修改锁优先于登录和账号行，避免改密与写业务互相等待。"""

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import load_only

from qihe.models.identity import Account, Login
from qihe.repositories.base import page_query, page_records


async def member(db: AsyncSession, shop: str, staff_id: str) -> Account | None:
    """查本店管理员，不以账号标识跨店读取，也不允许把买家变成员工。"""
    return await db.scalar(
        select(Account)
        .where(Account.shop == shop, Account.role == "ADMIN", Account.id == staff_id)
        .with_for_update()
    )


async def staff_page(
    db: AsyncSession, shop: str, offset: int, limit: int
) -> tuple[list[Account], int]:
    """按建立时间分页，只取已分配岗位人员的运营资料，不读口令摘要和买家身份。"""
    ordering = (Account.created_at, Account.id)
    ids = (
        select(Account.id)
        .where(Account.shop == shop, Account.role == "ADMIN", Account.position.is_not(None))
        .order_by(*ordering)
    )
    columns = load_only(
        Account.id,
        Account.subject,
        Account.active,
        Account.position,
        Account.revision,
        raiseload=True,
    )
    return await page_records(
        db, page_query(Account, ids, offset, limit).options(columns).order_by(*ordering)
    )


async def revoke(db: AsyncSession, account: Account) -> None:
    """在同一事务撤销所有旧会话，恢复账号时不能恢复旧令牌。"""
    await db.execute(
        update(Login)
        .where(Login.account_id == account.id, Login.revoked.is_(False))
        .values(revoked=True)
    )
