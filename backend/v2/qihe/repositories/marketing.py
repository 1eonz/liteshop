"""会员资料按店铺与买家隔离；活动行锁串行同一活动的限量领取及占用。"""

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from qihe.models.marketing import Campaign as Campaign
from qihe.models.marketing import Entitlement as Entitlement
from qihe.models.marketing import Membership as Membership
from qihe.models.marketing import OrderReward as OrderReward
from qihe.repositories.base import now, page_query, page_records


async def membership(db: AsyncSession, shop: str, buyer: str) -> Membership | None:
    """只读本人本店选择，不查询电话和顾客资料。"""
    return await db.scalar(
        select(Membership).where(Membership.shop == shop, Membership.account_id == buyer)
    )


async def points(db: AsyncSession, member: str) -> int:
    """逐单按实际商品净额满一元积一分，退款时原单余额同步更新。"""
    return int(
        await db.scalar(
            select(func.sum(OrderReward.amount_cents // 100)).where(
                OrderReward.membership_id == member
            )
        )
        or 0
    )


async def reward(db: AsyncSession, key: str) -> OrderReward | None:
    """调用方先核实原订单并取得写锁，非会员旧单没有记录。"""
    return await db.scalar(select(OrderReward).where(OrderReward.order_id == key))


async def campaign(db: AsyncSession, shop: str, key: str, *, lock: bool = True) -> Campaign | None:
    """报价预读不占活动，领取及下单须锁定活动后重查实际余量。"""
    query = select(Campaign).where(Campaign.shop == shop, Campaign.id == key)
    return await db.scalar(query.with_for_update() if lock else query)


async def counts(db: AsyncSession, ids: list[str]) -> dict[str, tuple[int, int, int]]:
    """按活动批量统计已发行、下单占用和实收核销数，避免运营列表逐行取数。"""
    if not ids:
        return {}
    rows = await db.execute(
        select(
            Entitlement.campaign_id,
            func.count(),
            func.count().filter(Entitlement.status == "RESERVED"),
            func.count().filter(Entitlement.status == "USED"),
        )
        .where(Entitlement.campaign_id.in_(ids))
        .group_by(Entitlement.campaign_id)
    )
    return {key: (total, reserved, used) for key, total, reserved, used in rows}


async def entitlement(db: AsyncSession, campaign_id: str, buyer: str) -> Entitlement | None:
    """同一活动中按本人查询，不暴露其他顾客的优惠状态。"""
    return await db.scalar(
        select(Entitlement).where(
            Entitlement.campaign_id == campaign_id, Entitlement.account_id == buyer
        )
    )


async def reserved(db: AsyncSession, order_id: str) -> tuple[Entitlement, str] | None:
    """凭当前已锁定原单取得占用，退款后不将核销记录重新开放。"""
    row = (
        await db.execute(
            select(Entitlement, Campaign.kind)
            .join(Campaign)
            .where(Entitlement.order_id == order_id, Entitlement.status == "RESERVED")
        )
    ).one_or_none()
    return (row[0], row[1]) if row else None


async def campaigns(
    db: AsyncSession, shop: str, offset: int, limit: int
) -> tuple[list[Campaign], int]:
    """仅列出本店活动，创建时间相同按唯一编号保持分页稳定。"""
    sort = (Campaign.created_at.desc(), Campaign.id)
    ids = select(Campaign.id).where(Campaign.shop == shop).order_by(*sort)
    return await page_records(db, page_query(Campaign, ids, offset, limit).order_by(*sort))


async def offers(
    db: AsyncSession, shop: str, buyer: str
) -> list[tuple[Campaign, Entitlement | None]]:
    """当前活动和本人历史权益按时间倒序展示，未领取的停用活动不可见。"""
    instant = now()
    query = (
        select(Campaign, Entitlement)
        .outerjoin(
            Entitlement,
            (Entitlement.campaign_id == Campaign.id) & (Entitlement.account_id == buyer),
        )
        .where(
            Campaign.shop == shop,
            or_(
                Entitlement.id.is_not(None),
                Campaign.active & (Campaign.starts_at <= instant) & (Campaign.ends_at > instant),
            ),
        )
        .order_by(Campaign.created_at.desc(), Campaign.id)
    )
    return [(campaign, offer) for campaign, offer in await db.execute(query)]
