"""按店铺和角色检索会话、申请回执和精简审计记录。"""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import load_only

from qihe.models.identity import Account as Account
from qihe.models.identity import Audit as Audit
from qihe.models.identity import Login as Login
from qihe.models.identity import Receipt as Receipt
from qihe.models.identity import Store as Store
from qihe.repositories.base import insert, lock_key, page_query, page_records


async def store(db: AsyncSession, code: str, editing: bool = False) -> Store | None:
    """普通请求共享读取店铺条件，维护档案、授权等动作独占，避免操作中途切换核准范围。"""
    query = select(Store).where(Store.code == code).with_for_update(read=not editing)
    return await db.scalar(query.execution_options(populate_existing=True))


async def find_account(db: AsyncSession, shop: str, role: str, subject: str) -> Account | None:
    """同一设备并行登录时只创建一个买家；后台账号不自动补建。"""
    if role == "BUYER":
        await lock_key(db, f"account:{shop}:{subject}")
    return await db.scalar(
        select(Account).where(
            Account.shop == shop, Account.role == role, Account.subject == subject
        )
    )


async def login(
    db: AsyncSession, shop: str, session_id: str, writing: bool
) -> tuple[Login, Account] | None:
    """同一买家的写请求串行，防止购物车累加丢失、地址双默认及登出竞态。"""
    query = (
        select(Login, Account)
        .join(Account, Login.account_id == Account.id)
        .where(Login.id == session_id, Account.shop == shop)
        .with_for_update(read=not writing)
        .execution_options(populate_existing=True)
    )
    row = (await db.execute(query)).one_or_none()
    return (row[0], row[1]) if row else None


async def receipt(
    db: AsyncSession, shop: str, actor: str, action: str, request_id: str
) -> Receipt | None:
    """锁住同一意图直到提交，等待者只能看到完整回执或回滚后的空结果。"""
    await lock_key(db, f"intent:{shop}:{actor}:{action}:{request_id}")
    return await db.scalar(
        select(Receipt).where(
            Receipt.shop == shop,
            Receipt.actor == actor,
            Receipt.action == action,
            Receipt.client_request_id == request_id,
        )
    )


async def audit(
    db: AsyncSession,
    shop: str,
    actor: str,
    action: str,
    resource: str,
    request_id: str,
    *,
    operator: str = "",
    change: str = "",
) -> None:
    """审计仅记录本店动作、内部引用与固定摘要，不保存原请求或敏感字段。"""
    await insert(
        db,
        Audit(
            shop=shop,
            actor=actor,
            action=action,
            resource=resource,
            request_id=request_id,
            operator=operator,
            change=change,
        ),
    )


async def audit_log(
    db: AsyncSession, shop: str, offset: int, limit: int
) -> tuple[list[Audit], int]:
    """本店操作按最近发生时间优先，仅取授权运营人员标识和摘要。"""
    ordering = (Audit.created_at.desc(), Audit.id)
    ids = select(Audit.id).where(Audit.shop == shop).order_by(*ordering)
    columns = load_only(
        Audit.id,
        Audit.action,
        Audit.resource,
        Audit.created_at,
        Audit.request_id,
        Audit.operator,
        Audit.change,
        raiseload=True,
    )
    page = page_query(Audit, ids, offset, limit).options(columns).order_by(*ordering)
    return await page_records(db, page)


async def conflicting_store(
    db: AsyncSession, demonstration: bool, app_id: str | None, merchant: str | None
) -> bool:
    """同一部署不能混合演示与实店，也不可让其他商户或 AppID 管理已有门店。"""
    from sqlalchemy import or_

    mismatch = or_(
        Store.demonstration != demonstration,
        Store.wechat_app_id.is_distinct_from(app_id),
        Store.wechat_merchant_id.is_distinct_from(merchant),
    )
    return await db.scalar(select(Store.code).where(mismatch).limit(1)) is not None


async def outside_storefront(db: AsyncSession, codes: frozenset[str]) -> bool:
    """检查是否遗漏已开店号。停业和下架不应切断历史订单、售后和申诉入口。"""
    return await db.scalar(select(Store.code).where(Store.code.not_in(codes)).limit(1)) is not None
