"""店铺核准范围、公开状态和可编辑开关的统一判断。"""

from qihe.core.errors import conflict, forbidden
from qihe.repositories.base import now
from qihe.schemas.identity import AdminSettingsResponse, ShopResponse, StoreSettings
from qihe.services.context import Work


def allowed(work: Work, department: str) -> bool:
    """受限类目需在核定有效期内并有公示资料，普通商品不受这两个开关影响。"""
    store = work.store
    if department == "DAILY":
        return True
    if store.licensed_until <= now() or not store.qualification.strip():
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


def public(work: Work) -> ShopResponse:
    """公开页显示裁剪后的营业状态，停用 OTC 时隐藏其服务信息。"""
    store = work.store
    otc = enabled(work, "OTC")
    return ShopResponse(
        code=store.code,
        name=store.name,
        private_enabled=enabled(work, "PRIVATE"),
        otc_enabled=otc,
        pharmacist_on_duty=otc and store.pharmacist_on_duty,
        customer_phone=store.customer_phone,
        qualification=store.qualification,
        pharmacy_notice=store.pharmacy_notice if otc else "",
        payment_mode=work.runtime.config.mode,
        revision=store.revision,
    )


def settings(work: Work) -> AdminSettingsResponse:
    """后台同时展示获准上限和实际开关，允许在范围失效后主动关停。"""
    store = work.store
    return AdminSettingsResponse(
        code=store.code,
        name=store.name,
        private_enabled=store.private_enabled,
        otc_enabled=store.otc_enabled,
        pharmacist_on_duty=store.pharmacist_on_duty,
        customer_phone=store.customer_phone,
        qualification=store.qualification,
        pharmacy_notice=store.pharmacy_notice,
        payment_mode=work.runtime.config.mode,
        revision=store.revision,
        private_allowed=allowed(work, "PRIVATE"),
        otc_allowed=allowed(work, "OTC"),
    )


async def update(work: Work, body: StoreSettings) -> AdminSettingsResponse:
    """在店铺独占行锁内按版本校验，重放只返回当前状态，不重新覆盖新值。"""
    if await work.intent("updateSettings", body):
        return settings(work)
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
    await work.record("updateSettings", store.code, body)
    return settings(work)
