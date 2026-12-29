"""按地区、履约组和最新商品版本计算服务端报价，并在下单前复核全部条件。"""

import json
from collections import Counter
from dataclasses import dataclass
from datetime import timedelta
from decimal import Decimal
from typing import cast

from qihe.core.errors import conflict, invalid, missing
from qihe.repositories import checkout as repo
from qihe.repositories.base import insert, now
from qihe.schemas.checkout import (
    DeliveryGroup,
    LineInput,
    OrderCreate,
    OrderLine,
    QuoteCreate,
    QuoteResponse,
)
from qihe.schemas.common import Department
from qihe.services import catalog, marketing
from qihe.services import freight as rates
from qihe.services.context import Work

# 包装策略与服务端运费规则独立，费用由 freight 按类目和实际配送省份计算。
PACKAGES = {
    "DAILY": "常规包装",
    "PRIVATE": "中性外箱，第三方账单可能显示商户信息",
    "OTC": "药品单独包装，保留标签与储运提示",
}


@dataclass
class Calculation:
    """仅在请求内保留明细，数据库报价表只存条件摘要。"""

    selections: dict[str, catalog.Selection]
    groups: list[DeliveryGroup]
    subtotal: int
    freight: int
    digest: str

    def response(self, row: repo.Quote) -> QuoteResponse:
        """给购买方逐项列出需要确认的限制和该报价的有效期。"""
        display_groups = [group.model_copy(deep=True) for group in self.groups]
        # 附图只用于本次展示。报价指纹和成交快照仅保存不可变素材键。
        for group in display_groups:
            for line in group.items:
                line.image_data = self.selections[line.sku_id].product.image_data or ""
        departments = {group.department for group in display_groups}
        return QuoteResponse(
            groups=display_groups,
            discount_cents=sum(
                line.discount_cents for group in display_groups for line in group.items
            ),
            subtotal_cents=self.subtotal,
            freight_cents=self.freight,
            total_cents=self.subtotal + self.freight,
            quote_token=row.id,
            expires_at=row.expires_at,
            requires_private_consent="PRIVATE" in departments,
            requires_otc_consent="OTC" in departments,
        )


async def calculate(
    work: Work, items: list[LineInput], province: str, *, editing: bool, campaign_id: str = ""
) -> Calculation:
    """服务端重新查产品、价格和数量；报价不占用，下单时锁住商品后执行相同计算。"""
    ids = [item.sku_id for item in items]
    if len(set(ids)) != len(ids):
        raise invalid("items")
    selections = await catalog.select_skus(work, ids, editing=editing)
    if len(selections) != len(ids):
        raise missing()
    totals: Counter[str] = Counter()
    lines: dict[str, list[OrderLine]] = {}
    versions: dict[str, int] = {}
    total_yuan = Decimal(0)
    for item in items:
        selected = selections[item.sku_id]
        product, sku = selected.product, selected.sku
        totals[product.id] += item.quantity
        selected.check(work, item.quantity, totals[product.id])
        versions[product.id] = product.revision
        total_yuan += Decimal(sku.price_cents) / 100 * item.quantity
        lines.setdefault(product.department, []).append(
            OrderLine(
                product_id=product.id,
                sku_id=sku.id,
                title=product.title,
                sku_label=sku.label,
                image_key=product.image_key,
                department=cast(Department, product.department),
                price_cents=sku.price_cents,
                quantity=item.quantity,
                weight_grams=sku.weight_grams,
                return_policy=product.return_policy,
            )
        )
    groups = [
        DeliveryGroup(
            department=cast(Department, key),
            packaging=PACKAGES[key],
            freight_cents=rates.shipping_fee(work, key, province, lines[key]),
            items=lines[key],
        )
        for key in PACKAGES
        if key in lines
    ]
    subtotal = int(total_yuan * 100)
    if campaign_id:
        amount, revision = await marketing.discount(
            work, campaign_id, groups, subtotal, editing=editing
        )
        subtotal -= amount
    freight = sum(group.freight_cents for group in groups)
    if not 0 < subtotal + freight <= 2147483647:
        raise conflict("单笔金额超出支持范围")
    conditions = [
        work.store.code,
        work.actor,
        work.store.revision,
        versions,
        work.store.freight_revision,
        province,
        [group.model_dump() for group in groups],
    ]
    # 原价订单沿用历史报价指纹，活动单另绑定实际活动和发布版本。
    if campaign_id:
        conditions.append((campaign_id, revision))
    digest = work.security.digest(
        "quote", json.dumps(conditions, ensure_ascii=False, sort_keys=True)
    )
    return Calculation(selections, groups, subtotal, freight, digest)


def _verify(row: repo.Quote | None, calculation: Calculation) -> repo.Quote:
    """到期、已使用、换价、换地区或版本变化均不得按旧凭据继续。"""
    if row is None or row.expires_at <= now() or row.used or row.fingerprint != calculation.digest:
        raise conflict("报价已失效，请重新结算")
    return row


async def quote(work: Work, body: QuoteCreate) -> QuoteResponse:
    """每次重试按最新可见范围重算；原有效期不顺延。"""
    existing = await work.intent("createQuote", body)
    calculation = await calculate(
        work, body.items, body.province, editing=False, campaign_id=body.campaign_id
    )
    if existing:
        row = _verify(await repo.quote(work.db, work.actor, existing.resource), calculation)
    else:
        row = await insert(
            work.db,
            repo.Quote(
                account_id=work.actor,
                fingerprint=calculation.digest,
                expires_at=now() + timedelta(minutes=10),
            ),
        )
        await work.record("createQuote", row.id, body, audit=False)
    return calculation.response(row)


async def consume(work: Work, body: OrderCreate) -> Calculation:
    """锁定原报价后校验本人、金额和每一项必要确认；同一事务中消费一次。"""
    original = await repo.quote(work.db, work.actor, body.quote_token)
    if not original:
        raise conflict("报价无效，请重新结算")
    calculation = await calculate(
        work, body.items, body.address.province, editing=True, campaign_id=body.campaign_id
    )
    row = _verify(original, calculation)
    result = calculation.response(row)
    if result.total_cents != body.total_cents:
        raise conflict("金额已变更，请重新确认")
    if result.requires_private_consent and not body.private_consent:
        raise invalid("privateConsent")
    if result.requires_otc_consent and not body.otc_consent:
        raise invalid("otcConsent")
    row.used = True
    return calculation
