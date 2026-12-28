"""购物车是用户意图，展示与操作始终重新判断可见性、限购和库存。"""

from typing import cast

from qihe.core.errors import conflict, missing
from qihe.repositories import checkout as repo
from qihe.repositories.base import insert
from qihe.schemas.checkout import CartItemUpdate, CartLine, CartResponse, LineInput
from qihe.schemas.common import Department
from qihe.services import catalog
from qihe.services.context import Work


async def read(work: Work) -> CartResponse:
    """未通过声明、类目关闭或下架后只允许知道有一条可删除记录。"""
    rows = await repo.cart(work.db, work.actor)
    selections = await catalog.select_skus(work, [r.sku_id for r in rows])
    items = []
    for row in rows:
        selection = selections.get(row.sku_id)
        if not selection:
            raise missing()
        product, sku = selection.product, selection.sku
        department = cast(Department, product.department)
        reason = catalog.held(work, product)
        if not catalog.visible(work, product):
            items.append(
                CartLine(
                    sku_id=sku.id,
                    quantity=row.quantity,
                    department=department,
                    blocked_reason=reason,
                )
            )
            continue
        stock = catalog.available(sku)
        if not reason and row.quantity > stock:
            reason = "可售库存不足，请减少数量或移除"
        if not reason and row.quantity > product.max_per_order:
            reason = "已超过单笔可购数量"
        items.append(
            CartLine(
                sku_id=sku.id,
                quantity=row.quantity,
                department=department,
                product_id=product.id,
                title=product.title,
                sku_label=sku.label,
                image_key=product.image_key,
                image_data=product.image_data or "",
                price_cents=sku.price_cents,
                available_stock=stock,
                max_per_order=product.max_per_order,
                blocked_reason=reason,
            )
        )
    return CartResponse(items=items)


async def set_item(work: Work, sku_id: str, body: CartItemUpdate) -> CartResponse:
    """重复 ADD 不二次累加，SET 在账号锁内校验最新值。重放也按当前权限裁剪。"""
    if await work.intent("setCartItem", body, sku_id):
        return await read(work)
    rows = await repo.cart(work.db, work.actor)
    # 返回值需要重读全车，先按统一顺序锁定涉及的全部商品，避免与多商品下单相互等待。
    selections = await catalog.select_skus(work, [sku_id, *(row.sku_id for row in rows)])
    selected = selections.get(sku_id)
    if not selected:
        raise missing()
    row = next((r for r in rows if r.sku_id == sku_id), None)
    target = body.quantity + (row.quantity if row and body.mode == "ADD" else 0)
    selected.check(work, target, target)
    if row:
        row.quantity = target
    else:
        await insert(work.db, repo.CartLine(account_id=work.actor, sku_id=sku_id, quantity=target))
    await work.record("setCartItem", sku_id, body, sku_id, audit=False)
    return await read(work)


async def remove(work: Work, sku_id: str) -> CartResponse:
    """移除无需当前具备购买资格，删除失败不影响其他行。"""
    if not await work.intent("deleteCartItem", resource=sku_id):
        if not await repo.remove_cart(work.db, work.actor, sku_id):
            raise missing()
        await work.record("deleteCartItem", sku_id, resource=sku_id, audit=False)
    return await read(work)


async def consume(work: Work, items: list[LineInput]) -> None:
    """从购物车结算只消耗选中的件数，任一行在确认前减少过多则整单回滚。"""
    rows = {row.sku_id: row for row in await repo.cart(work.db, work.actor)}
    for item in items:
        row = rows.get(item.sku_id)
        if not row or row.quantity < item.quantity:
            raise conflict("购物车已变更，请返回重新选择")
        if row.quantity == item.quantity:
            await repo.remove_cart(work.db, work.actor, item.sku_id)
        else:
            row.quantity -= item.quantity
