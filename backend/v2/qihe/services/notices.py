"""服务事件与原操作在同一事务登记。买家控制两个独立渠道，未接入正式短信和微信发送。"""

from collections.abc import Collection
from itertools import batched
from typing import Literal, cast

from qihe.core.errors import conflict, forbidden
from qihe.platform import notices as adapter
from qihe.repositories import care as repo
from qihe.repositories.base import insert
from qihe.schemas.care import (
    DeliveryState,
    NoticeKind,
    NotificationsResponse,
    NotificationUpdate,
    ServiceNotice,
)
from qihe.services.context import Work


def view(row: repo.Notice, *, merchant: bool = False) -> ServiceNotice:
    """站内事件只返回中性分类，买家不可由通知推断具体批次。"""
    return ServiceNotice(
        id=row.id,
        order_id=row.order_id,
        kind=cast(NoticeKind, row.kind),
        created_at=row.created_at,
        subscription_state=cast(DeliveryState, row.subscription_state),
        sms_state=cast(DeliveryState, row.sms_state),
        batch_id=row.source if merchant and row.kind == "RECALL" else "",
    )


async def inbox(work: Work) -> NotificationsResponse:
    """无偏好记录时保持默认关闭，读取本身不替买家作授权。"""
    preference = await repo.preferences(work.db, work.store.code, work.actor)
    rows = await repo.recent(work.db, work.store.code, work.actor)
    return NotificationsResponse(
        subscribe=bool(preference and preference.subscribe),
        sms=bool(preference and preference.sms),
        revision=preference.revision if preference else 1,
        list=[view(row) for row in rows],
    )


async def update(work: Work, body: NotificationUpdate) -> NotificationsResponse:
    """按当前修订登记或撤回。重放只读取最新偏好，避免把撤回状态覆盖回旧授权。"""
    if await work.intent("updateNotifications", body):
        return await inbox(work)
    if (body.subscribe or body.sms) and not adapter.offline(work.runtime.config):
        raise forbidden()
    row = await repo.preferences(work.db, work.store.code, work.actor, editing=True)
    if body.revision != (row.revision if row else 1):
        raise conflict("通知选项已变更，请重新读取")
    if not row:
        row = await insert(
            work.db,
            repo.Preference(
                shop=work.store.code, account_id=work.actor, subscribe=False, sms=False, revision=1
            ),
        )
    row.subscribe = body.subscribe
    row.sms = body.sms
    row.revision += 1
    # 私有回执由账号和动作定位。商家通用审计只展示店号及修订，不公开买家编号或偏好。
    await work.record(
        "updateNotifications", work.store.code, body, change=f"服务通知偏好修订 {row.revision}"
    )
    return await inbox(work)


def _channel(
    work: Work, enabled: bool, kind: NoticeKind, channel: Literal["SUBSCRIBE", "SMS"]
) -> DeliveryState:
    """只有本次明确授权才会进入替身，离线失败保留可重试状态，不影响已发生的交易。"""
    if not enabled:
        return "DISABLED"
    try:
        return adapter.deliver(work.runtime.config, kind, channel)
    except OSError:
        return "FAILED"


async def publish(work: Work, order_ids: Collection[str], kind: NoticeKind, source: str) -> None:
    """由业务成功分支调用，使用原批次、发货单、退款号或服务记录识别唯一事件。"""
    if not order_ids:
        return
    # 同时限制查询 IN 参数和插入参数，避免大批次召回超出 asyncpg 参数上限。
    for batch in batched(order_ids, 1000):
        entries: list[dict[str, str]] = []
        for order_id, subscribe, sms in await repo.recipients(work.db, work.store.code, batch):
            entries.append(
                {
                    "order_id": order_id,
                    "kind": kind,
                    "source": source,
                    "subscription_state": _channel(work, subscribe, kind, "SUBSCRIBE"),
                    "sms_state": _channel(work, sms, kind, "SMS"),
                }
            )
        await repo.append_notices(work.db, entries)


async def retry(work: Work, account_id: str, row: repo.Notice) -> None:
    """只补失败或未决的渠道，已成功的渠道不再触发，已撤回的失败项转为关闭。"""
    preference = await repo.preferences(work.db, work.store.code, account_id)
    pending = {"FAILED", "PENDING"}
    if row.subscription_state not in pending and row.sms_state not in pending:
        raise conflict("当前没有可重试的渠道")
    kind = cast(NoticeKind, row.kind)
    if row.subscription_state in pending:
        row.subscription_state = _channel(
            work, bool(preference and preference.subscribe), kind, "SUBSCRIBE"
        )
    if row.sms_state in pending:
        row.sms_state = _channel(work, bool(preference and preference.sms), kind, "SMS")
