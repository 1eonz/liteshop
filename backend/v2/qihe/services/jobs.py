"""本机 API 进程内定时核对到期订单、退款和发货同步，支持单次手动补跑。"""

import asyncio
from uuid import uuid4

import structlog

from qihe.core.config import Settings
from qihe.repositories import funds, orders
from qihe.repositories.base import now
from qihe.services import channel_scope, order_views, payments, refunds, shipping
from qihe.services.context import Runtime, unit

log = structlog.get_logger()


async def sweep(runtime: Runtime) -> None:
    """各订单独立提交，抢到锁后重读终态，渠道失败保留原状态和占用等待下一轮。"""
    async with runtime.sessions() as db:
        candidates = await orders.due(db)
    for shop, order_id in candidates:
        trace = uuid4()
        try:
            async with unit(runtime, shop, trace) as work:
                row = await order_views.load(work, order_id, buyer=False)
                # 更换配置后只保留待核对状态，不能替未绑定的旧单推断平台身份。
                channel_scope.require(runtime.config, row)
                if row.status == "PENDING_PAYMENT" and row.expires_at <= now():
                    await payments.cancel_unpaid(work, row)
                    await work.audit("checkExpiredOrder", row.id)
                elif row.payment_status == "REFUNDING":
                    payment = await funds.payment(work.db, row.id)
                    if payment:
                        await refunds.verify(work, row, payment)
                elif row.status == "SHIPPED" and row.shipping_sync in ("PENDING", "FAILED"):
                    await shipping.sync(work, row)
        except Exception as error:
            runtime.incidents.record("order_reconcile_deferred", trace)
            log.warning(
                "order_reconcile_deferred",
                request_id=str(trace),
                user_id="system",
                kind=type(error).__name__,
            )


async def monitor(runtime: Runtime) -> None:
    """每 30 秒扫描一次；暂时不可用时不中断下一轮，进程关闭通过取消任务退出。"""
    while True:
        try:
            await sweep(runtime)
        except Exception as error:
            trace = uuid4()
            runtime.incidents.record("reconcile_unavailable", trace)
            log.warning(
                "reconcile_unavailable",
                request_id=str(trace),
                user_id="system",
                kind=type(error).__name__,
            )
        await asyncio.sleep(30)


async def run_once(config: Settings) -> None:
    """命令行只运行一轮，结束时释放所有连接。"""
    from qihe.services.runtime import open_runtime

    async with open_runtime(config) as runtime:
        await sweep(runtime)
