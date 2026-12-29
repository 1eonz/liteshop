"""统一收款入账、主动查证和关单规则，供回调、买家操作和超时任务共用。"""

from uuid import uuid4

from qihe.core.errors import ApiError, conflict, forbidden, missing, upstream
from qihe.platform.channel import Trade
from qihe.repositories import funds, orders
from qihe.repositories.base import insert
from qihe.services import channel_scope, marketing, order_views
from qihe.services.context import Runtime, Work, unit


async def payer(work: Work, order: orders.Order) -> str:
    """取原 AppID 下登录得到的买家身份，拒绝把本机订单发往微信。"""
    channel_scope.require(work.runtime.config, order)
    if order.mode != "WECHAT":
        raise forbidden()
    encrypted = await orders.payer(work.db, order)
    if not encrypted:
        raise forbidden()
    return work.security.open(encrypted)


async def account(work: Work, order: orders.Order, payment: funds.Payment, trade: Trade) -> None:
    """只记录身份和金额均已核实的成功流水。停业或召回不能抹去已收资金。"""
    channel_scope.require(work.runtime.config, order)
    if (
        trade.reference != payment.id
        or trade.status != "SUCCESS"
        or not trade.transaction
        or trade.amount != order.total_cents
        or payment.order_id != order.id
    ):
        raise forbidden()
    if order.mode == "WECHAT" and trade.openid != await payer(work, order):
        raise forbidden()
    existing = await funds.charge(work.db, trade.transaction)
    if existing:
        if existing.payment_id != payment.id or existing.amount_cents != trade.amount:
            raise forbidden()
        return
    # 迟到的第一笔已核实交易保存原路退款事件，不恢复订单，不重做库存释放。
    current = await funds.payment(work.db, order.id)
    late = (
        order.status == "CANCELLED"
        and order.payment_status == "CLOSED"
        and payment.status == "CLOSED"
        and current is None
        and not await funds.charged(work.db, order.id)
    )
    mismatch = not late and (
        order.status != "PENDING_PAYMENT"
        or payment.status != "PENDING"
        or current is None
        or current.id != payment.id
    )
    await insert(
        work.db,
        funds.Charge(
            order_id=order.id,
            payment_id=payment.id,
            transaction_id=trade.transaction,
            amount_cents=trade.amount,
            needs_review=mismatch,
        ),
    )
    if late:
        payment.transaction_id = trade.transaction
        payment.status = "REFUNDING"
        order.payment_status = "REFUNDING"
        await insert(work.db, funds.LateRefund(payment_id=payment.id, amount_cents=trade.amount))
        await work.audit("lateRefundPending", order.id)
        return
    if mismatch:
        if order.payment_status in ("UNPAID", "CLOSED", "PENDING"):
            order.payment_status = "SUCCESS"
        if order.status == "PENDING_PAYMENT":
            await advance(work, order, "PENDING_PAYMENT", "PAID")
        await work.audit("chargeNeedsReview", order.id)
        return
    payment.transaction_id = trade.transaction
    payment.status = "SUCCESS"
    order.payment_status = "SUCCESS"
    await advance(work, order, "PENDING_PAYMENT", "PAID")
    await marketing.redeem(work, order)
    await work.audit("paymentConfirmed", order.id)


async def advance(work: Work, order: orders.Order, previous: str, target: str) -> None:
    """以旧状态作为 SQL 条件，失败时回滚相同事务中的库存和回执。"""
    if not await orders.transition(work.db, order, previous, target):
        raise conflict()


def close_attempt(order: orders.Order, payment: funds.Payment) -> None:
    """仅在确认未付款后关闭本次尝试，原订单仍可在有效期内重新支付。"""
    if payment.status != "PENDING" or order.status != "PENDING_PAYMENT":
        raise conflict()
    payment.status = "CLOSED"
    order.payment_status = "UNPAID"


def local_trade(order: orders.Order, payment: funds.Payment) -> Trade:
    """本机唯一本地流水只由显式选择成功或延迟到账的模拟渠道产生。"""
    if order.mode != "LOCAL":
        raise forbidden()
    return Trade(payment.id, "SUCCESS", "local-" + payment.id, order.total_cents)


async def refresh(work: Work, order: orders.Order, payment: funds.Payment) -> None:
    """外部 I/O 后按固定顺序刷新同一会话里的 ORM 实例，不能拿旧状态覆盖回调。"""
    owner = work.account is not None and work.account.role == "BUYER"
    await order_views.load(work, order.id, buyer=owner)
    channel_scope.require(work.runtime.config, order)
    if not await funds.payment(work.db, order.id, payment.id):
        raise missing()


async def reconcile(
    work: Work, order: orders.Order, payment: funds.Payment, *, closing: bool = False
) -> Trade | None:
    """查询原单，支付中与关单响应未知时保留占用；微信需查到终态后才能释放。"""
    channel_scope.require(work.runtime.config, order)
    if payment.status != "PENDING":
        raise conflict()
    if order.mode == "LOCAL":
        if payment.delayed:
            await account(work, order, payment, local_trade(order, payment))
        else:
            close_attempt(order, payment)
        return None
    await work.reserve_channel("payment", order.id)
    async with work.outside():
        trade = await work.channel.query(payment.id)
        if closing and trade.status == "NOTPAY":
            # 关单和到账可能并发，不能以请求返回成功替代对最终状态的确认。
            try:
                await work.channel.close(payment.id)
            except ApiError:
                # 微信可能已在关单竞态中收到付款；只按随后查询到的交易结果推进。
                trade = await work.channel.query(payment.id)
                if trade.status not in ("CLOSED", "SUCCESS"):
                    raise
            else:
                trade = await work.channel.query(payment.id)
    await refresh(work, order, payment)
    if trade.reference != payment.id:
        raise upstream()
    if trade.status == "SUCCESS":
        await account(work, order, payment, trade)
    elif payment.status != "PENDING" or order.status != "PENDING_PAYMENT":
        # 其他请求已核实收款或关单，迟到的未支付结果不覆盖终态。
        return trade
    elif trade.status == "CLOSED":
        close_attempt(order, payment)
    elif closing:
        # ABSENT 可能是预下单在途或暂时不可见，不能推定已关闭。
        raise conflict("支付状态尚未确认，暂不能取消")
    else:
        # 只有明确 NOTPAY 才恢复可支付，保留原商户单号。USERPAYING 或未知结果仍需查证。
        order.payment_status = "UNPAID" if trade.status == "NOTPAY" else "PENDING"
    return trade


async def callback(runtime: Runtime, headers: dict[str, str], body: bytes) -> None:
    """仅接受经过微信协议认证的通知，事务提交完成后才允许入口应答。"""
    if runtime.channel is None or runtime.config.mode != "WECHAT":
        raise forbidden()
    trade = runtime.channel.callback(headers, body)
    async with runtime.sessions() as db:
        locator = await funds.reference(db, trade.reference)
    if locator is None:
        raise missing()
    shop, order_id = locator
    async with unit(runtime, shop, uuid4()) as work:
        order = await order_views.load(work, order_id, buyer=False)
        payment = await funds.payment(work.db, order_id, trade.reference)
        if payment is None:
            raise missing()
        await account(work, order, payment, trade)
