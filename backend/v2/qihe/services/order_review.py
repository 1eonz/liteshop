"""交易前复核原单。先读原始分配，再检查渠道、商品、批次与成交额，不改变订单或库存。"""

from collections import Counter
from dataclasses import dataclass, field

from qihe.core.errors import ApiError, conflict
from qihe.repositories import catalog as stock
from qihe.repositories import funds
from qihe.repositories import orders as repo
from qihe.schemas.checkout import Address, DeliveryGroup
from qihe.schemas.fulfillment import DispatchLot
from qihe.services import catalog, channel_scope
from qihe.services.context import Work
from qihe.services.freight import allowed_rule


def groups(order: repo.Order) -> list[DeliveryGroup]:
    """从数据库快照创建独立副本，解析失败时停止履约，不能套用当前商品信息。"""
    return [DeliveryGroup.model_validate(item) for item in order.groups]


@dataclass
class Review:
    """保留当前事务的批次分配和独立的成交快照。跨渠道调用后必须重新检查。"""

    reason: str
    allocations: list[stock.Allocation]
    lots: list[str]
    dispatched: list[DispatchLot]
    # 这里只保留一次校验的只读来源。可能包含未获展示授权的行，调试输出不得展开它们。
    original: list[DeliveryGroup] = field(repr=False)

    def require(self) -> None:
        """写操作在改变交易前调用。只读详情使用 reason 提示原因，仍可查看历史。"""
        if self.reason:
            raise conflict(self.reason)


def _product_hold(
    work: Work,
    order: repo.Order,
    original: list[DeliveryGroup],
    selections: dict[str, catalog.Selection],
    *,
    age_required: bool,
) -> str:
    """只检查仍待支付或待发货的商品，按原配送组顺序返回首个阻断原因。"""
    address = Address.model_validate_json(work.security.open(order.address_secret))
    freight = sum(group.freight_cents for group in original)
    totals: Counter[str] = Counter()
    for group in original:
        try:
            # 按原收件省份核对当前能否发货，不能把门店的新费率套到已成交的旧单。
            allowed_rule(work, group.department, address.province)
        except ApiError:
            # 仍允许查询历史、取消和退货，所以将禁运转换为提示，不在此处中断请求。
            return "当前配送条件已不适用，请联系门店"
        if freight != order.freight_cents:
            return "配送条件已变化，请联系门店"
        if (group.department == "PRIVATE" and not order.private_consent) or (
            group.department == "OTC" and not order.otc_consent
        ):
            return "缺少必要的购买确认，请联系门店"
        for line in group.items:
            selected = selections.get(line.sku_id)
            if (
                not selected
                or selected.product.id != line.product_id
                or selected.product.department != group.department
            ):
                return "商品状态已变化，请联系门店"
            product = selected.product
            # 限购以商品为单位，同款的多个规格必须合计；有多个原因时沿用原先的限购提示优先级。
            totals[product.id] += line.quantity
            reason = catalog.held(work, product, age_required=age_required)
            if totals[product.id] > product.max_per_order:
                return "已超过当前购买上限"
            if reason:
                return reason
    return ""


def _allocation_hold(
    allocations: list[stock.Allocation],
    batches: dict[str, stock.Batch],
    requested: dict[str, int],
) -> str:
    """逐批核对有效期、召回、锁定量与占用状态，再按规格比对实占总数和下单件数。"""
    reserved: Counter[str] = Counter()
    for allocation in allocations:
        batch = batches.get(allocation.batch_id)
        if (
            not batch
            or not catalog.usable(batch)
            or batch.locked < allocation.quantity
            or allocation.state != "RESERVED"
        ):
            return "原分配批次不可用，请联系门店"
        reserved[batch.sku_id] += allocation.quantity
    if dict(reserved) != requested:
        return "库存分配异常，请联系门店"
    return ""


async def review(
    work: Work, order: repo.Order, *, editing: bool = False, age_required: bool = True
) -> Review:
    """按原单读取分配。editing 为真时加商品锁；年龄声明仅按调用场景核验。"""
    original = groups(order)
    requested = {line.sku_id: line.quantity for group in original for line in group.items}
    selections = await catalog.select_skus(work, list(requested), editing=editing)
    batches = {b.id: b for choice in selections.values() for b in choice.sku.batches}
    allocations = await stock.allocations(work.db, order.id)
    lots = [batches[a.batch_id].lot_no for a in allocations if a.batch_id in batches]
    dispatched = [
        DispatchLot(
            sku_id=batches[a.batch_id].sku_id,
            lot_no=batches[a.batch_id].lot_no,
            quantity=a.quantity,
        )
        for a in allocations
        if a.state == "SHIPPED" and a.batch_id in batches
    ]
    result = Review("", allocations, lots, dispatched, original)
    # 已交运订单也需要保留出库批次供售后追溯，但不能再用发货前的预占规则核对。
    if not channel_scope.matches(work.runtime.config, order):
        result.reason = channel_scope.HOLD_REASON
        return result
    if await funds.needs_review(work.db, order.id):
        result.reason = "有到账异常，请联系门店核对"
        return result
    if order.status not in ("PENDING_PAYMENT", "PAID"):
        return result
    result.reason = _product_hold(work, order, original, selections, age_required=age_required)
    if result.reason:
        return result
    result.reason = _allocation_hold(allocations, batches, requested)
    if result.reason:
        return result

    # 每行优惠已经是该行全部件数的合计，只扣一次；配送费另行核对。
    subtotal_cents = sum(
        item.quantity * item.price_cents - item.discount_cents
        for group in original
        for item in group.items
    )
    if subtotal_cents != order.subtotal_cents:
        result.reason = "订购金额异常，请联系门店核对"
    return result
