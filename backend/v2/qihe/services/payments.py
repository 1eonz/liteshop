"""买家发起与恢复支付、本机结果模拟以及未支付取消。"""

from typing import cast

from qihe.core.errors import conflict, forbidden, missing
from qihe.repositories import funds, orders
from qihe.repositories.base import insert, now
from qihe.schemas.common import PaymentMode, PaymentStatus
from qihe.schemas.orders import (
    LocalPaymentUpdate,
    OrderResponse,
    PaymentResponse,
    WechatPaymentArgs,
)
from qihe.services import channel_scope, inventory, marketing, settlement
from qihe.services import order_views as views
from qihe.services.context import Work


def _result(
    order: orders.Order, payment: funds.Payment, args: WechatPaymentArgs | None = None
) -> PaymentResponse:
    """真实调起参数只跟随原支付尝试，模拟或已结束的尝试一律返回 null。"""
    return PaymentResponse(
        order_id=order.id,
        payment_id=payment.id,
        mode=cast(PaymentMode, order.mode),
        status=cast(PaymentStatus, payment.status),
        wechat=args,
    )


async def _eligible(work: Work, order: orders.Order) -> None:
    """签名和首次预支付前分别复核授权、期限、SKU 和分配批次。"""
    if order.status != "PENDING_PAYMENT" or order.expires_at <= now():
        raise conflict("订单已结束或超时")
    (await views.review(work, order)).require()


async def start(work: Work, order_id: str) -> PaymentResponse:
    """先写入商户单号，再调用外部渠道。响应未知时以同一单号查证，不新建第二笔。"""
    replay = await work.intent("startPayment", resource=order_id)
    order = await views.load(work, order_id)
    channel_scope.require(work.runtime.config, order)
    payment = await funds.payment(work.db, order.id, replay.resource if replay else None)
    if replay and not payment:
        raise missing()
    if payment and payment.status != "PENDING":
        if replay:
            return _result(order, payment)
        raise conflict("请查看原订单的支付结果")
    await _eligible(work, order)
    fresh = payment is None
    if not payment:
        payment = await insert(work.db, funds.Payment(order_id=order.id, submitted=True))
        order.payment_status = "PENDING"
    if not replay:
        await work.record("startPayment", payment.id, resource=order_id)
    if order.mode == "LOCAL":
        return _result(order, payment)
    await work.reserve_channel("payment", order.id)
    if not fresh and order.payment_status == "PENDING":
        trade = await settlement.reconcile(work, order, payment)
        if payment.status != "PENDING":
            return _result(order, payment)
        if (
            trade is None
            or trade.status == "PENDING"
            or (trade.status == "ABSENT" and payment.prepay_secret)
        ):
            raise conflict("支付处理中，请查询原订单")
        await _eligible(work, order)
    order.payment_status = "PENDING"
    if not payment.prepay_secret:
        # 取出本单必要字段后在事务外调用。返回时平台可能先回调，运营也可能关闭资格或召回。
        payer = await settlement.payer(work, order)
        async with work.outside():
            prepay = await work.channel.prepay(
                payment.id, order.total_cents, payer, order.expires_at
            )
        await settlement.refresh(work, order, payment)
        if payment.status != "PENDING":
            return _result(order, payment)
        await _eligible(work, order)
        payment.prepay_secret = work.security.seal(prepay)
    args = work.channel.sign(work.security.open(payment.prepay_secret))
    return _result(order, payment, args)


async def simulate(work: Work, payment_id: str, body: LocalPaymentUpdate) -> OrderResponse:
    """本机渠道只允许原买家报告一次结果，PENDING 必须等原单查证才能记账。"""
    if work.runtime.config.mode != "LOCAL" or not work.store.demonstration:
        raise forbidden()
    replay = await work.intent("simulatePayment", body, payment_id)
    locator = await funds.reference(work.db, payment_id)
    if not locator or locator[0] != work.store.code:
        raise missing()
    order = await views.load(work, locator[1])
    payment = await funds.payment(work.db, order.id, payment_id)
    if not payment or order.mode != "LOCAL":
        raise missing()
    if replay:
        return await views.detail(work, order)
    if payment.status != "PENDING" or payment.delayed:
        raise conflict("本次模拟结果已提交，请查询原订单")
    if body.outcome == "SUCCESS":
        await settlement.account(work, order, payment, settlement.local_trade(order, payment))
    elif body.outcome == "CANCEL":
        settlement.close_attempt(order, payment)
    else:
        payment.delayed = True
    await work.record("simulatePayment", order.id, body, payment_id)
    return await views.detail(work, order)


async def check(work: Work, order_id: str) -> OrderResponse:
    """原结果未决时主动查证，重复请求直接返回持久化状态。"""
    replay = await work.intent("checkPayment", resource=order_id)
    order = await views.load(work, order_id)
    channel_scope.require(work.runtime.config, order)
    if not replay:
        payment = await funds.payment(work.db, order.id)
        if payment and payment.status == "PENDING":
            await settlement.reconcile(work, order, payment, closing=order.expires_at <= now())
        elif payment and payment.status == "REFUNDING":
            from qihe.services.refunds import verify

            await verify(work, order, payment)
        if not await work.intent("checkPayment", resource=order_id):
            await work.record("checkPayment", order.id, resource=order_id)
    return await views.detail(work, order)


async def cancel_unpaid(work: Work, order: orders.Order) -> None:
    """先处理在途支付，确认未支付才释放本单占用，已核实收款优先于取消。"""
    channel_scope.require(work.runtime.config, order)
    if order.status != "PENDING_PAYMENT":
        raise conflict()
    payment = await funds.payment(work.db, order.id)
    if payment:
        await settlement.reconcile(work, order, payment, closing=True)
    if order.payment_status == "SUCCESS" or order.status == "CANCELLED":
        return
    if order.payment_status != "UNPAID":
        raise conflict()
    check = await views.review(work, order, editing=True, age_required=False)
    # 已关停、召回或过期时仍可释放，不能因商品不再可售导致永久锁货。
    await inventory.finish(work, check.allocations, shipping=False)
    order.payment_status = "CLOSED"
    await settlement.advance(work, order, "PENDING_PAYMENT", "CANCELLED")
    await marketing.release(work, order.id)


async def cancel(work: Work, order_id: str) -> OrderResponse:
    """与超时任务共享相同的关单与解锁规则。"""
    replay = await work.intent("cancelOrder", resource=order_id)
    order = await views.load(work, order_id)
    if not replay:
        await cancel_unpaid(work, order)
        if not await work.intent("cancelOrder", resource=order_id):
            await work.record("cancelOrder", order.id, resource=order_id)
    return await views.detail(work, order)
