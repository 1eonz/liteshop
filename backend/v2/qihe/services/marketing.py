"""本店日用品活动。报价复核与名额占用、核销和退款均在原有交易工作单元内完成。"""

from typing import cast

from qihe.core.errors import conflict, missing
from qihe.core.publication import plain
from qihe.repositories import marketing as repo
from qihe.repositories import orders
from qihe.repositories.base import insert, now
from qihe.schemas.checkout import DeliveryGroup
from qihe.schemas.common import PageResponse, PaginationQuery
from qihe.schemas.marketing import (
    CampaignCreate,
    CampaignResponse,
    CampaignUpdate,
    MemberOffer,
    MembershipResponse,
    MembershipUpdate,
    OfferStatus,
)
from qihe.services.context import Work


def _active(campaign: repo.Campaign) -> bool:
    """活动以服务端时钟判断，结束时刻不再开放新领取或下单。"""
    return campaign.active and campaign.starts_at <= now() < campaign.ends_at


async def _campaign(work: Work, key: str, *, lock: bool = True) -> repo.Campaign:
    """跨门店编号与不存在的活动均拒绝，不披露其归属。"""
    campaign = await repo.campaign(work.db, work.store.code, key, lock=lock)
    if not campaign:
        raise missing()
    return campaign


def _summary(row: repo.Campaign, stats: dict[str, tuple[int, int, int]]) -> CampaignResponse:
    """运营统计只展示聚合结果；已发行数包含占用与用过的份数。"""
    claimed, reserved, used = stats.get(row.id, (0, 0, 0))
    return CampaignResponse.model_validate(
        {
            **{
                field: getattr(row, field)
                for field in CampaignResponse.model_fields
                if hasattr(row, field)
            },
            "claimed": claimed,
            "reserved": reserved,
            "used": used,
        }
    )


async def list_campaigns(work: Work, page: PaginationQuery) -> PageResponse[CampaignResponse]:
    """按店分页取条款与统计。"""
    rows, total = await repo.campaigns(work.db, work.store.code, page.offset, page.size)
    stats = await repo.counts(work.db, [row.id for row in rows])
    return page.response([_summary(row, stats) for row in rows], total)


async def create(work: Work, body: CampaignCreate) -> CampaignResponse:
    """活动条款创建后不可改价。请求重放返回同一活动的最新统计。"""
    replay = await work.intent("createCampaign", body)
    if replay:
        row = await _campaign(work, replay.resource)
    else:
        if body.ends_at <= now():
            raise conflict("活动截止时间已过")
        row = await insert(
            work.db,
            repo.Campaign(
                shop=work.store.code,
                name=plain(body.name, "name"),
                kind=body.kind,
                value=body.value,
                limit=body.limit,
                threshold_cents=body.threshold_cents,
                starts_at=body.starts_at,
                ends_at=body.ends_at,
            ),
        )
        await work.record("createCampaign", row.id, body, change="新建日用品活动")
    return _summary(row, await repo.counts(work.db, [row.id]))


async def update(work: Work, key: str, body: CampaignUpdate) -> CampaignResponse:
    """停用不改变已下单权益，恢复时沿用原时段和已用名额。"""
    replay = await work.intent("updateCampaign", body, key)
    row = await _campaign(work, key)
    if not replay:
        if row.revision != body.revision or (body.active and row.ends_at <= now()):
            raise conflict("活动已变更或到期，请重新核对")
        row.revision += 1
        row.active = body.active
        await work.record(
            "updateCampaign", key, body, key, change="启用活动" if body.active else "暂停活动"
        )
    return _summary(row, await repo.counts(work.db, [row.id]))


def _status(row: repo.Campaign, item: repo.Entitlement | None, claimed: int) -> OfferStatus:
    """超过总数仍保留已领券的个人资格；暂停期间保留原单占用和核销记录。"""
    if item and item.status in ("USED", "RESERVED"):
        return cast(OfferStatus, item.status)
    if not _active(row) or (not item and claimed >= row.limit):
        return "ENDED"
    return "CLAIMED" if item else "AVAILABLE"


async def membership(work: Work) -> MembershipResponse:
    """本人主动查看会员权益。未加入不显示既往记录和积分，可先阅读有效活动条款。"""
    member = await repo.membership(work.db, work.store.code, work.actor)
    joined = bool(member and member.joined)
    points = await repo.points(work.db, member.id) if member and joined else 0
    rows = await repo.offers(work.db, work.store.code, work.actor)
    stats = await repo.counts(work.db, [row.id for row, _ in rows])
    offers = []
    for row, item in rows:
        if not joined and not _active(row):
            continue
        status = _status(row, item if joined else None, stats.get(row.id, (0, 0, 0))[0])
        offers.append(
            MemberOffer.model_validate(
                {
                    **{
                        key: getattr(row, key)
                        for key in MemberOffer.model_fields
                        if key != "status"
                    },
                    "status": status,
                }
            )
        )
    return MembershipResponse(joined=joined, points=points, offers=offers)


async def _eligible(
    work: Work, key: str, *, lock: bool = True
) -> tuple[repo.Campaign, repo.Entitlement | None, OfferStatus]:
    """按买家和本店复核会员、活动、实余量与个人状态，不接受客户端报送折扣金额。"""
    member = await repo.membership(work.db, work.store.code, work.actor)
    if not member or not member.joined:
        raise conflict("请先加入本店会员")
    row = await _campaign(work, key, lock=lock)
    held = await repo.entitlement(work.db, key, work.actor)
    stats = await repo.counts(work.db, [key])
    return row, held, _status(row, held, stats.get(key, (0, 0, 0))[0])


async def choose(work: Work, body: MembershipUpdate) -> MembershipResponse:
    """加入和退出各自独立，同一买家跨设备也不能多领。退出不返还已用权益。"""
    if await work.intent("updateMembership", body):
        return await membership(work)
    if body.action == "CLAIM":
        campaign, _, status = await _eligible(work, body.campaign_id)
        if campaign.kind == "FULL_REDUCTION" or status != "AVAILABLE":
            raise conflict("当前活动不能重复领取或无需领取")
        await insert(
            work.db,
            repo.Entitlement(campaign_id=campaign.id, account_id=work.actor, status="CLAIMED"),
        )
    else:
        member = await repo.membership(work.db, work.store.code, work.actor)
        joined = body.action == "JOIN"
        if member:
            member.joined = joined
        else:
            await insert(
                work.db, repo.Membership(shop=work.store.code, account_id=work.actor, joined=joined)
            )
    await work.record("updateMembership", work.store.code, body, audit=False)
    return await membership(work)


async def discount(
    work: Work, key: str, groups: list[DeliveryGroup], subtotal: int, *, editing: bool
) -> tuple[int, int]:
    """按各行原价累计比例向下分配优惠尾分，返回总减免和活动版本供报价指纹核对。"""
    if len(groups) != 1 or groups[0].department != "DAILY":
        raise conflict("仅纯日用品订单可选活动")
    row, _, status = await _eligible(work, key, lock=editing)
    expected = "AVAILABLE" if row.kind == "FULL_REDUCTION" else "CLAIMED"
    if status != expected or subtotal < row.threshold_cents:
        raise conflict("未达到活动条件，请核对优惠选择")
    # 折扣按应付万分比四舍五入到分，运费不参加计算。
    amount = (
        subtotal - (subtotal * row.value + 5000) // 10000 if row.kind == "PERCENT" else row.value
    )
    if not 0 < amount < subtotal:
        raise conflict("优惠超出本单可用金额")
    gross = allocated = 0
    for line in groups[0].items:
        gross += line.price_cents * line.quantity
        through = gross * amount // subtotal
        line.discount_cents = through - allocated
        allocated = through
        if line.price_cents * line.quantity - line.discount_cents < line.quantity:
            raise conflict("优惠后每件实付至少一分")
    return amount, row.revision


async def reserve(work: Work, key: str, order_id: str) -> None:
    """下单复核已取得活动排他锁，后续在同一事务内绑定订单；任何库存失败一并回滚。"""
    entry = await repo.entitlement(work.db, key, work.actor)
    if entry:
        entry.order_id = order_id
        entry.status = "RESERVED"
    else:
        await insert(
            work.db,
            repo.Entitlement(
                campaign_id=key, account_id=work.actor, order_id=order_id, status="RESERVED"
            ),
        )


async def release(work: Work, order_id: str) -> None:
    """支付已关闭的原单才退回券，满减释放活动名额。"""
    held = await repo.reserved(work.db, order_id)
    if held:
        item, kind = held
        if kind == "FULL_REDUCTION":
            await work.db.delete(item)
        else:
            item.status = "CLAIMED"
            item.order_id = None


async def redeem(work: Work, order: orders.Order) -> None:
    """仅首笔正常核实收款后登记使用和积分，迟到款或异常到账不增加积分。"""
    if len(order.groups) != 1 or order.groups[0].get("department") != "DAILY":
        return
    held = await repo.reserved(work.db, order.id)
    if held:
        held[0].status = "USED"
    member = await repo.membership(work.db, order.shop, order.account_id)
    if member and member.joined:
        await insert(
            work.db,
            repo.OrderReward(
                order_id=order.id, membership_id=member.id, amount_cents=order.subtotal_cents
            ),
        )


async def refund(work: Work, order: orders.Order) -> None:
    """纯日用单仅在退清时退运费，部分退款全部来自商品实付，按剩余净额重算积分。"""
    reward = await repo.reward(work.db, order.id)
    if reward:
        reward.amount_cents = max(0, order.subtotal_cents - order.refunded_cents)
