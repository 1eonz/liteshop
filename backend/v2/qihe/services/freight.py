"""按本店现行分区费率报价，已成交订单只复核配送许可。"""

from qihe.core.errors import conflict, invalid
from qihe.schemas.checkout import OrderLine
from qihe.schemas.fulfillment import FreightResponse, FreightRule, FreightUpdate
from qihe.services.context import Work

REGIONS = (
    "北京",
    "天津",
    "河北",
    "山西",
    "内蒙古",
    "辽宁",
    "吉林",
    "黑龙江",
    "上海",
    "江苏",
    "浙江",
    "安徽",
    "福建",
    "江西",
    "山东",
    "河南",
    "湖北",
    "湖南",
    "广东",
    "广西",
    "海南",
    "重庆",
    "四川",
    "贵州",
    "云南",
    "西藏",
    "陕西",
    "甘肃",
    "青海",
    "宁夏",
    "新疆",
)
REMOTE = ("西藏", "青海", "新疆")
# 接受省级简称和准确全称。不能拼接任意后缀，以免不规范的收货区域误入配送范围。
REGION_SUFFIXES = {
    "北京": "市",
    "上海": "市",
    "天津": "市",
    "重庆": "市",
    "内蒙古": "自治区",
    "新疆": "维吾尔自治区",
    "广西": "壮族自治区",
    "宁夏": "回族自治区",
    "西藏": "自治区",
}


def location(province: str) -> str:
    """只使用可识别的省级行政区域，拒绝任意前缀拼接绕过配送规则。"""
    value = province.strip()
    for region in REGIONS:
        if value in (region, region + REGION_SUFFIXES.get(region, "省")):
            return region
    raise invalid("province")


BASE_FEES = {"DAILY": 600, "PRIVATE": 800, "OTC": 1000}


def defaults(demonstration: bool) -> list[FreightRule]:
    """演示保留原三类费率与偏远地区加收。实店未核验前默认禁止配送，避免样单运费进入正式结算。"""
    rules = []
    for key, base in BASE_FEES.items():
        for remote in (False, True) if demonstration else (False,):
            blocked = not demonstration or (remote and key == "OTC")
            amount = 0 if blocked else base + (800 if remote else 0)
            rules.append(
                FreightRule.model_validate(
                    {
                        "department": key,
                        "regions": list(REMOTE) if remote else [],
                        "mode": "BLOCK" if blocked else "COUNT",
                        "firstUnits": 1,
                        "stepUnits": 1,
                        "firstCents": amount,
                        "stepCents": 0,
                    }
                )
            )
    return rules


def current(work: Work) -> FreightResponse:
    """只读店铺行上的原子版本和费率快照，未配置时按演示或实店策略初始化。"""
    store = work.store
    if store.freight_rules is None:
        rules = defaults(
            store.demonstration or bool(work.runtime.config.test_schema and not store.wechat_app_id)
        )
    else:
        rules = [FreightRule.model_validate(row) for row in store.freight_rules]
    return FreightResponse(revision=store.freight_revision, rules=rules)


async def update(work: Work, body: FreightUpdate) -> FreightResponse:
    """同类目只允许一条默认规则，省级覆盖不重复。更新与报价、建单通过门店锁串行。"""
    if await work.intent("updateFreight", body):
        return current(work)
    if work.store.freight_revision != body.revision:
        raise conflict()
    fallback: set[str] = set()
    seen: set[tuple[str, str]] = set()
    for rule in body.rules:
        if not rule.regions:
            if rule.department in fallback:
                raise invalid("regions")
            fallback.add(rule.department)
        for region in rule.regions:
            key = (rule.department, region)
            if region not in REGIONS or key in seen:
                raise invalid("regions")
            if rule.department == "OTC" and region in REMOTE and rule.mode != "BLOCK":
                raise conflict("该地区暂无法满足药品储运要求")
            seen.add(key)
    if fallback != set(BASE_FEES):
        raise invalid("rules")
    work.store.freight_rules = [rule.model_dump() for rule in body.rules]
    work.store.freight_revision += 1
    await work.record(
        "updateFreight",
        work.store.code,
        body,
        change=f"配送规则更新，版本 {work.store.freight_revision}",
    )
    return current(work)


def allowed_rule(work: Work, department: str, province: str) -> FreightRule:
    """药品储运禁区始终优先，地区规则其次，最后才用缺省规则，缺少依据时拒绝配送。"""
    region = location(province)
    if department == "OTC" and region in REMOTE:
        raise conflict("该地区暂无法满足药品储运要求")
    selected = None
    for rule in current(work).rules:
        if rule.department != department:
            continue
        if region in rule.regions:
            selected = rule
            break
        if not rule.regions:
            selected = rule
    if not selected or selected.mode == "BLOCK":
        raise conflict("所选地区暂不支持该类目配送")
    return selected


def shipping_fee(work: Work, department: str, province: str, lines: list[OrderLine]) -> int:
    """整组汇总克数或件数后按阶梯向上取整，计重缺失即拒绝，不用默认估值。"""
    rule = allowed_rule(work, department, province)
    units = 0
    for item in lines:
        if rule.mode == "WEIGHT":
            if not item.weight_grams:
                raise conflict("商品尚未登记实重，暂不能配送至该地区")
            units += item.quantity * item.weight_grams
        else:
            units += item.quantity
    remaining = max(0, units - rule.first_units)
    steps = (remaining + rule.step_units - 1) // rule.step_units
    amount = rule.first_cents + steps * rule.step_cents
    if amount > 2147483647:
        raise conflict("运费超出支持范围")
    return amount
