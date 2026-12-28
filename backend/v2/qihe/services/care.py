"""商家经营记录。药学服务、召回联系及通知重试共用订单锁和服务权限。"""

from typing import Literal, cast

from qihe.core.errors import conflict, forbidden, missing
from qihe.core.publication import plain
from qihe.repositories import care as repo
from qihe.repositories import orders
from qihe.repositories.base import insert
from qihe.schemas.care import CareCreate, CareKind, CareRecord, FollowUp, OrderCareResponse
from qihe.services import notices, order_views, vouchers
from qihe.services.access import permissions
from qihe.services.context import Work
from qihe.services.shops import enabled


def _record(work: Work, row: repo.CareEntry) -> CareRecord:
    """仅在已校验的门店经营上下文解密，通用日志和通知均不包含正文。"""
    return CareRecord(
        id=row.id,
        actor_id=row.actor_id,
        kind=cast(CareKind, row.kind),
        created_at=row.created_at,
        note=work.security.open(row.note_secret),
        notice_id=row.notice_id or "",
        outcome=cast(FollowUp | Literal["NOT_APPLICABLE"], row.outcome),
    )


async def _detail(work: Work, order: orders.Order) -> OrderCareResponse:
    """凭证缺失不影响查看召回处置，所有从表按当前已核实的原单编号查询。"""
    entries = await repo.history(work.db, order.id)
    events = await repo.events(work.db, order.id)
    return OrderCareResponse(
        order_id=order.id,
        voucher=await vouchers.document(work, order, merchant=True),
        records=[_record(work, item) for item in entries],
        notices=[notices.view(event, merchant=True) for event in events],
    )


async def detail(work: Work, order_id: str) -> OrderCareResponse:
    """只供已持有 SERVICE 的商家查阅，访问审计仅保留原单编号。"""
    order = await order_views.load(work, order_id, buyer=False, editing=False)
    await work.audit("getOrderCare", order_id)
    return await _detail(work, order)


async def _pharmacy(work: Work, order: orders.Order) -> None:
    """药学登记需要本店经营管理权、在岗药师、获准的经营范围及原单已购药品。"""
    if (
        "SETTINGS" not in permissions(work.account)
        or not work.store.pharmacist_on_duty
        or not enabled(work, "OTC")
    ):
        raise forbidden()
    if not any(
        group.department == "OTC" for group in order_views.groups(order)
    ) or not await vouchers.document(work, order, merchant=True):
        raise conflict("需要本店已核实的非处方药订单")


async def record(work: Work, order_id: str, body: CareCreate) -> OrderCareResponse:
    """登记动作、重试结果和加密说明与原请求共同提交，重放不重复登记或模拟。"""
    replay = await work.intent("recordOrderCare", body, order_id)
    order = await order_views.load(work, order_id, buyer=False)
    if body.kind == "PHARMACY":
        await _pharmacy(work, order)
    if replay:
        return await _detail(work, order)
    note = plain(body.note, "note")
    if body.kind != "PHARMACY":
        notice = await repo.event(work.db, order_id, body.notice_id)
        if not notice:
            raise missing()
        if notice.kind == "RECALL" and await repo.disposed(work.db, notice.id):
            raise conflict("这次召回已登记处置")
        if body.kind == "FOLLOW_UP" and notice.kind != "RECALL":
            raise conflict("跟进记录必须对应本单召回")
        if body.kind == "RETRY":
            await notices.retry(work, order.account_id, notice)
    entry = await insert(
        work.db,
        repo.CareEntry(
            order_id=order_id,
            actor_id=work.actor,
            notice_id=body.notice_id or None,
            kind=body.kind,
            note_secret=work.security.seal(note),
            outcome=body.outcome or "NOT_APPLICABLE",
        ),
    )
    if body.kind == "PHARMACY":
        await notices.publish(work, [order.id], "SERVICE", entry.id)
    await work.record(
        "recordOrderCare", entry.id, body, order_id, change=f"经营登记 {entry.kind} {entry.outcome}"
    )
    return await _detail(work, order)
