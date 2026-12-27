"""仅在本机导入虚构的两家样例门店，重复执行不覆盖运营修改和库存。"""

from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from qihe.core.config import Settings
from qihe.core.database import database
from qihe.core.security import hash_password
from qihe.models.base import now
from qihe.models.catalog import Batch, Product, Sku
from qihe.models.identity import Account, Store
from qihe.repositories.base import lock_key

# 素材由移动端本地白名单匹配。演示药名、标识、机构均不具备真实销售资格。
PRODUCTS = [
    (
        "DAILY",
        "towel",
        "云柔洁面巾",
        "柔软亲肤，干湿两用",
        "日常清洁后轻按吸水，使用后及时更换。",
        "60 抽",
        "100 抽",
        1690,
    ),
    (
        "DAILY",
        "bottle",
        "青柚净手液",
        "细腻泡沫，清新柚香",
        "清洁双手后用清水冲洗干净，仅供外用。",
        "300 ml",
        "500 ml",
        2490,
    ),
    (
        "DAILY",
        "mask",
        "蒸汽眼罩",
        "舒缓热敷，独立包装",
        "使用前检查包装完好，温度过高时立即取下。",
        "5 片",
        "10 片",
        1990,
    ),
    (
        "DAILY",
        "pouch",
        "随行收纳包",
        "轻便分隔，收好随身用品",
        "分区整理日常用品，建议手洗并自然晾干。",
        "雾灰",
        "松绿",
        3290,
    ),
    (
        "PRIVATE",
        "massage",
        "温感按摩器",
        "轻巧便携，独立封装",
        "仅供成年人使用。请阅读随附说明，使用前后注意清洁。",
        "轻巧款",
        "标准款",
        12900,
    ),
    (
        "PRIVATE",
        "ring",
        "柔韧亲密环",
        "柔软材质，贴合设计",
        "仅供成年人使用。如有不适请立即停止，勿与他人共用。",
        "单件装",
        "双件装",
        5900,
    ),
    (
        "OTC",
        "vitamin",
        "维生素片（演示）",
        "非处方药演示资料",
        "虚构商品，展示非处方药的选购与咨询流程。",
        "20 片",
        "40 片",
        2250,
    ),
    (
        "OTC",
        "ointment",
        "外用软膏（演示）",
        "非处方药演示资料",
        "虚构商品，仅展示外用类非处方药资料结构。",
        "10 克",
        "20 克",
        1580,
    ),
    (
        "OTC",
        "lozenge",
        "润喉含片（演示）",
        "非处方药演示资料",
        "虚构商品，不具备真实的药品批件或用药指引。",
        "12 片",
        "24 片",
        1250,
    ),
]


def make_product(shop: str, position: int) -> Product:
    """每种规格提供两个可售批次，较早批次先出库，可验证拆批、召回和锁定。"""
    department, image, title, subtitle, description, first, second, cents = PRODUCTS[position]
    warning = approval = manufacturer = instructions = ""
    policy = "未使用且包装完好，可联系门店申请退换。质量问题请及时反馈。"
    limit = 20
    if department == "PRIVATE":
        limit = 6
        warning = "仅限成年人。采用中性外箱，支付账单及第三方物流记录仍可能显示商户信息。"
        policy = "请确认封签完好。拆封后不适用无理由退换，质量投诉不受此限制。"
    if department == "OTC":
        limit = 2
        warning = "演示药品，不能购买实物或用于诊疗。请仔细阅读说明书并按说明使用或在药师指导下购买和使用。"
        approval = f"演示资料 {position + 1:02}（非有效批准文号）"
        manufacturer = "演示制药单位（虚构）"
        instructions = "本品仅供流程演示，不提供剂量建议。实际用药请咨询执业药师。"
        policy = "药品按独立包装配送，非质量问题不退换。质量或储运问题请立即反馈。"
    product = Product(
        shop=shop,
        department=department,
        position=position,
        title=title,
        subtitle=subtitle,
        image_key=image,
        description=description,
        warning=warning,
        approval_no=approval,
        manufacturer=manufacturer,
        instructions=instructions,
        return_policy=policy,
        max_per_order=limit,
        skus=[],
    )
    for index, label in enumerate((first, second)):
        sku = Sku(
            position=index,
            label=label,
            weight_grams=100 * (index + 1),
            price_cents=cents + index * 500,
            batches=[],
        )
        for batch_no, days in enumerate((180, 365)):
            sku.batches.append(
                Batch(
                    lot_no=f"DEMO-{position + 1:02}{index + 1}{batch_no + 1}",
                    expires_on=now().date() + timedelta(days=days),
                    physical=1 if batch_no == 0 else 39,
                )
            )
        product.skus.append(sku)
    return product


async def seed_store(db: AsyncSession, config: Settings, code: str, name: str) -> None:
    """首次导入门店、独立管理员和商品；缺口令时不生成可猜测的默认账号。"""
    if await db.scalar(select(Store).where(Store.code == code)):
        return
    password = config.values.get(f"{code.upper()}_ADMIN_PASSWORD", "")
    if not 16 <= len(password.encode()) <= 72:
        raise RuntimeError("本地运营口令未正确初始化")
    primary = code == "qihe"
    db.add(
        Store(
            code=code,
            name=name,
            demonstration=True,
            private_allowed=True,
            otc_allowed=True,
            licensed_until=now() + timedelta(days=365),
            private_enabled=primary,
            otc_enabled=primary,
            pharmacist_on_duty=primary,
            qualification="本机演示门店，无真实经营或药品销售资质",
            customer_phone="400-000-0000",
            pharmacy_notice="演示咨询服务，请勿提交病历或处方。实际用药请咨询执业药师。",
        )
    )
    await db.flush()
    db.add(
        Account(
            shop=code,
            role="ADMIN",
            subject="operator",
            position="OWNER",
            password_hash=await hash_password(password),
        )
    )
    db.add_all(make_product(code, i) for i in range(len(PRODUCTS)))


async def seed(config: Settings) -> None:
    """一次事务完成首次导入；失败后可安全重试，既有门店不做回填。"""
    if config.mode != "LOCAL":
        raise RuntimeError("拒绝在非本机模式装载演示资料")
    engine = database(config)
    try:
        async with async_sessionmaker(engine).begin() as session:
            await lock_key(session, "qihe-seed")
            await seed_store(session, config, "qihe", "栖和")
            await seed_store(session, config, "songyu", "松屿")
    finally:
        await engine.dispose()
