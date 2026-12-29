"""已核实交易的销售凭证。复用原单成交行与实际出库日志，不读取最新商品资料。"""

from qihe.core.errors import conflict, forbidden
from qihe.repositories import care as repo
from qihe.repositories import funds, orders
from qihe.schemas.care import VoucherLine, VoucherResponse
from qihe.services import order_views
from qihe.services.context import Work
from qihe.services.pricing import Calculation


def evidence(work: Work, calculation: Calculation) -> dict[str, dict[str, str]]:
    """建单时只保存凭证额外需要的店名和原规格对应的批准资料。"""
    snapshot = {"store": {"name": work.store.name}}
    for sku_id, selection in calculation.selections.items():
        product = selection.product
        snapshot[sku_id] = {"approvalNo": product.approval_no, "manufacturer": product.manufacturer}
    return snapshot


async def document(
    work: Work, order: orders.Order, *, merchant: bool = False
) -> VoucherResponse | None:
    """拒绝未核实、异常和取消后迟到的支付。凭证不带顾客身份，整单含私密行时需有效声明。"""
    if order.payment_status not in ("SUCCESS", "REFUNDING", "REFUNDED"):
        return None
    groups = order_views.groups(order)
    if (
        not merchant
        and not work.age_confirmed
        and any(group.department == "PRIVATE" for group in groups)
    ):
        raise forbidden()
    payment = await funds.payment(work.db, order.id)
    if not payment or not payment.transaction_id or await funds.needs_review(work.db, order.id):
        return None
    charge = await funds.charge(work.db, payment.transaction_id)
    if (
        not charge
        or charge.order_id != order.id
        or charge.payment_id != payment.id
        or charge.amount_cents != order.total_cents
        or await funds.late_refund(work.db, payment.id)
    ):
        return None
    snapshot = order.sale_evidence or {}
    lots = await repo.dispatch(work.db, order.shop, order.id)
    lines = []
    for group in groups:
        for line in group.items:
            saved = snapshot.get(line.sku_id, {})
            # 原行净额有尾分时拆分为两档相邻整数分，沿用旧凭证结构并保留原规格批号。
            net = line.price_cents * line.quantity - line.discount_cents
            unit, extra = divmod(net, line.quantity)
            for price, count in ((unit, line.quantity - extra), (unit + 1, extra)):
                if count:
                    lines.append(
                        VoucherLine(
                            title=line.title,
                            label=line.sku_label,
                            quantity=count,
                            unit_cents=price,
                            lots=lots.get(line.sku_id, []),
                            approval_no=saved.get("approvalNo", ""),
                            manufacturer=saved.get("manufacturer", ""),
                        )
                    )
    if (
        sum(line.unit_cents * line.quantity for line in lines) + order.freight_cents
        != charge.amount_cents
        or sum(line.quantity for line in lines) != order.item_count
    ):
        return None
    return VoucherResponse(
        order_no=order.number,
        shop_name=snapshot.get("store", {}).get("name", ""),
        paid_at=charge.created_at,
        paid_cents=charge.amount_cents,
        refunded_cents=order.refunded_cents,
        lines=lines,
    )


async def buyer_voucher(work: Work, order_id: str) -> VoucherResponse:
    """只允许当前买家读取本店原单，资料缺失时不返回推测金额。"""
    order = await order_views.load(work, order_id, editing=False)
    result = await document(work, order)
    if not result:
        raise conflict("请先核实原单支付和凭证资料")
    return result
