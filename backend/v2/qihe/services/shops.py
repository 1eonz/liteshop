"""店铺核准范围、公开状态和可编辑开关的统一判断。"""

import re
from datetime import datetime

from qihe.core.errors import conflict, forbidden, invalid
from qihe.core.publication import plain
from qihe.repositories.base import now
from qihe.schemas.identity import AdminSettingsResponse, ShopResponse, StoreSettings
from qihe.schemas.staff import StoreProfileResponse, StoreProfileUpdate
from qihe.services import store_pages
from qihe.services.context import Work


def deadline(work: Work, department: str) -> datetime:
    """旧门店只有总期限，新增分项后取两者更早的截止时刻。"""
    store = work.store
    specific = store.private_until if department == "PRIVATE" else store.otc_until
    return min(store.licensed_until, specific or store.licensed_until)


def allowed(work: Work, department: str) -> bool:
    """受限类目需在核定有效期内并有公示资料，普通商品不受这两个开关影响。"""
    store = work.store
    if department == "DAILY":
        return True
    if deadline(work, department) <= now() or not store.qualification.strip():
        return False
    if department == "PRIVATE":
        return store.private_allowed
    return (
        department == "OTC"
        and store.otc_allowed
        and bool(store.pharmacy_notice.strip() and store.customer_phone.strip())
    )


def enabled(work: Work, department: str) -> bool:
    """开关只能进一步收紧部署许可，不能覆盖失效资质。"""
    if department == "DAILY":
        return True
    active = work.store.private_enabled if department == "PRIVATE" else work.store.otc_enabled
    return active and allowed(work, department)


async def public(work: Work) -> ShopResponse:
    """公开页显示裁剪后的营业状态和独立快照，装修不能写入或绕过 OTC 资格。"""
    store = work.store
    otc = enabled(work, "OTC")
    return ShopResponse(
        home=await store_pages.home(work),
        code=store.code,
        name=store.name,
        private_enabled=enabled(work, "PRIVATE"),
        otc_enabled=otc,
        pharmacist_on_duty=otc and store.pharmacist_on_duty,
        customer_phone=store.customer_phone,
        qualification=store.qualification,
        pharmacy_notice=store.pharmacy_notice if otc else "",
        private_until=deadline(work, "PRIVATE") if enabled(work, "PRIVATE") else None,
        otc_until=deadline(work, "OTC") if otc else None,
        payment_mode=work.runtime.config.mode,
        revision=store.revision,
    )


async def settings(work: Work) -> AdminSettingsResponse:
    """后台可核对生效首页、获准上限和实际开关，允许在范围失效后主动关停。"""
    store = work.store
    return AdminSettingsResponse(
        home=await store_pages.home(work),
        code=store.code,
        name=store.name,
        private_enabled=store.private_enabled,
        otc_enabled=store.otc_enabled,
        pharmacist_on_duty=store.pharmacist_on_duty,
        customer_phone=store.customer_phone,
        qualification=store.qualification,
        pharmacy_notice=store.pharmacy_notice,
        private_until=deadline(work, "PRIVATE") if store.private_allowed else None,
        otc_until=deadline(work, "OTC") if store.otc_allowed else None,
        payment_mode=work.runtime.config.mode,
        revision=store.revision,
        private_allowed=allowed(work, "PRIVATE"),
        otc_allowed=allowed(work, "OTC"),
    )


async def update(work: Work, body: StoreSettings) -> AdminSettingsResponse:
    """在店铺独占行锁内按版本校验，重放只返回当前状态，不重新覆盖新值。"""
    if await work.intent("updateSettings", body):
        return await settings(work)
    store = work.store
    if body.revision != store.revision:
        raise conflict()
    if (body.private_enabled and not allowed(work, "PRIVATE")) or (
        body.otc_enabled and not allowed(work, "OTC")
    ):
        raise forbidden()
    store.private_enabled = body.private_enabled
    store.otc_enabled = body.otc_enabled
    store.pharmacist_on_duty = body.pharmacist_on_duty
    store.revision += 1
    await work.record(
        "updateSettings", store.code, body, change=f"营业开关已修改，版本 {store.revision}"
    )
    return await settings(work)


def profile(work: Work) -> StoreProfileResponse:
    """仅向获准店主返回原始期限；历史门店分项许可沿用总期限。"""
    store = work.store
    return StoreProfileResponse(
        code=store.code,
        demonstration=store.demonstration,
        revision=store.revision,
        name=store.name,
        customer_phone=store.customer_phone,
        qualification=store.qualification,
        pharmacy_notice=store.pharmacy_notice,
        private_allowed=store.private_allowed,
        otc_allowed=store.otc_allowed,
        licensed_until=store.licensed_until,
        private_until=store.private_until
        or (store.licensed_until if store.private_allowed else None),
        otc_until=store.otc_until or (store.licensed_until if store.otc_allowed else None),
        evidence=store.evidence,
    )


async def change_profile(work: Work, body: StoreProfileUpdate) -> StoreProfileResponse:
    """门店独占锁内核对原版本和分项实据，改档案同时撤回两类营业开关与旧声明。"""
    store = work.store
    if await work.intent("updateStoreProfile", body):
        return profile(work)
    if body.revision != store.revision:
        raise conflict()
    if (
        not re.fullmatch(r"[\d +()\-]{5,32}", body.customer_phone, re.ASCII)
        or sum(c.isdigit() for c in body.customer_phone) < 5
    ):
        raise invalid("customerPhone")
    if body.private_allowed and body.private_until is None:
        raise invalid("privateUntil")
    if body.otc_allowed and body.otc_until is None:
        raise invalid("otcUntil")
    store.name = plain(body.name, "name")
    store.qualification = plain(body.qualification, "qualification")
    store.evidence = plain(body.evidence, "evidence")
    if "尚未核验" in (store.qualification, store.evidence):
        raise invalid("evidence")
    store.customer_phone = body.customer_phone.strip()
    store.pharmacy_notice = plain(
        body.pharmacy_notice, "pharmacyNotice", optional=not body.otc_allowed
    )
    store.licensed_until = body.licensed_until
    store.private_until = body.private_until
    store.otc_until = body.otc_until
    store.private_allowed = body.private_allowed
    store.otc_allowed = body.otc_allowed
    store.private_enabled = store.otc_enabled = store.pharmacist_on_duty = False
    store.revision += 1
    await work.record(
        "updateStoreProfile",
        store.code,
        body,
        change=f"经营档案更新，已暂停受限销售，版本 {store.revision}",
    )
    return profile(work)
