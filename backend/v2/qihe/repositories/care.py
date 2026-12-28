"""经营记录、订单归属、通知偏好和出库凭据的批量查询，事务提交由业务层统一处理。"""

from collections.abc import Collection

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from qihe.models.care import CareEntry as CareEntry
from qihe.models.care import Notice as Notice
from qihe.models.care import Preference as Preference
from qihe.models.catalog import InventoryEntry
from qihe.models.orders import Order


async def preferences(
    db: AsyncSession, shop: str, account: str, *, editing: bool = False
) -> Preference | None:
    """渠道重试和主动撤回读取同一行。首写由已鉴权的买家账户写锁保护。"""
    statement = select(Preference).where(Preference.shop == shop, Preference.account_id == account)
    return await db.scalar(statement.with_for_update(read=not editing))


async def recipients(
    db: AsyncSession, shop: str, orders: Collection[str]
) -> list[tuple[str, bool, bool]]:
    """召回一次按店批量连接所有受影响订单的偏好。永远不查询收货资料或外部联系方式。"""
    query = (
        select(Order.id, Preference.subscribe, Preference.sms)
        .outerjoin(
            Preference,
            (Order.account_id == Preference.account_id) & (Order.shop == Preference.shop),
        )
        .where(Order.shop == shop, Order.id.in_(orders))
    )
    return [(key, bool(subscribed), bool(sms)) for key, subscribed, sms in await db.execute(query)]


async def append_notices(db: AsyncSession, entries: list[dict[str, str]]) -> None:
    """接收上层分批的事件清单，数据库按订单和来源防重，空集合不生成默认记录。"""
    if entries:
        statement = (
            insert(Notice)
            .values(entries)
            .on_conflict_do_nothing(index_elements=["order_id", "kind", "source"])
        )
        await db.execute(statement)


async def recent(db: AsyncSession, shop: str, actor: str) -> list[Notice]:
    """个人访问同时按店、原单买家过滤，先截取最近五十条再返回。"""
    query = (
        select(Notice)
        .join(Order, Order.id == Notice.order_id)
        .where(Order.shop == shop, Order.account_id == actor)
        .order_by(Notice.created_at.desc(), Notice.id)
        .limit(50)
    )
    return list(await db.scalars(query))


async def events(db: AsyncSession, order_id: str) -> list[Notice]:
    """仅供已鉴权的商家读取该笔原单全部通知，包括需要手工跟进的旧召回。"""
    query = (
        select(Notice)
        .where(Notice.order_id == order_id)
        .order_by(Notice.created_at.desc(), Notice.id)
    )
    return list(await db.scalars(query))


async def event(db: AsyncSession, order_id: str, notice_id: str) -> Notice | None:
    """处理前核实通知归属，禁止同店内跨单或跨买家串联。"""
    return await db.scalar(
        select(Notice).where(Notice.id == notice_id, Notice.order_id == order_id).with_for_update()
    )


async def history(db: AsyncSession, order_id: str) -> list[CareEntry]:
    """按登记时间倒序提供单笔处置记录。"""
    query = (
        select(CareEntry)
        .where(CareEntry.order_id == order_id)
        .order_by(CareEntry.created_at.desc(), CareEntry.id)
    )
    return list(await db.scalars(query))


async def disposed(db: AsyncSession, notice_id: str) -> bool:
    """具体召回通知已处置后禁止用新留言退回待联系状态。"""
    query = select(CareEntry.id).where(
        CareEntry.notice_id == notice_id, CareEntry.outcome == "DISPOSED"
    )
    return await db.scalar(query.limit(1)) is not None


async def dispatch(db: AsyncSession, shop: str, order_id: str) -> dict[str, list[str]]:
    """提取已发生的出库流水。未发货和历史无依据时均不从当前批次反推。"""
    query = (
        select(InventoryEntry.sku_id, InventoryEntry.lot_no)
        .where(
            InventoryEntry.shop == shop,
            InventoryEntry.order_id == order_id,
            InventoryEntry.kind == "SHIP",
        )
        .order_by(InventoryEntry.lot_no)
    )
    result: dict[str, list[str]] = {}
    for sku, lot in await db.execute(query):
        result.setdefault(sku, []).append(lot)
    return result
