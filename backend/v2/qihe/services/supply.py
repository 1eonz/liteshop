"""本店档案管理。仓配可读仓位，不可查供应商联系人或管理档案。"""

import json

from qihe.core.errors import conflict, forbidden, invalid, missing
from qihe.core.publication import plain
from qihe.repositories import supply as repo
from qihe.repositories.base import insert
from qihe.schemas.supply import Supplier, SupplyResponse, SupplyUpdate, Warehouse
from qihe.services.access import permissions
from qihe.services.context import Work

# MAIN 只用于读写契约。数据库中主仓沿用旧批次，不创建第二份主仓库存。
MAIN = "MAIN"
MAIN_NAME = "主仓"


def manages(work: Work) -> bool:
    """设置权限叠加库存权限后才可查阅采购进价与供应商资料。"""
    return "SETTINGS" in permissions(work.account)


def require_manager(work: Work) -> None:
    """仅在入口已检查 INVENTORY 后调用。"""
    if not manages(work):
        raise forbidden()


async def read(work: Work) -> SupplyResponse:
    """仓配不查询完整供应商档案，店主及店长看到本店解密后的联系方式。"""
    warehouses = [Warehouse(id=MAIN, name=MAIN_NAME, revision=1, active=True)]
    warehouses.extend(
        Warehouse(id=row.id, name=row.name, revision=row.revision, active=row.active)
        for row in await repo.warehouses(work.db, work.store.code)
    )
    suppliers = []
    if manages(work):
        for item in await repo.suppliers(work.db, work.store.code):
            details = json.loads(work.security.open(item.details_secret))
            suppliers.append(
                Supplier(
                    id=item.id,
                    name=item.name,
                    revision=item.revision,
                    active=item.active,
                    **details,
                )
            )
    return SupplyResponse(warehouses=warehouses, suppliers=suppliers)


def _check_revision(row: repo.Supplier | repo.Warehouse | None, revision: int) -> None:
    """不存在的目标与编辑版本冲突分别返回，避免用户误建同名档案。"""
    if row is None:
        raise missing()
    if row.revision != revision:
        raise conflict("档案已变更，请刷新后重新核对")


async def _warehouse(work: Work, body: SupplyUpdate, name: str) -> str:
    """主仓由系统维护。停用前必须清空所有存放在备货仓的批次。"""
    if name == MAIN_NAME or any((body.contact, body.phone, body.address, body.note)):
        raise invalid("name")
    rows = await repo.warehouses(work.db, work.store.code)
    if any(row.name == name and row.id != body.id for row in rows):
        raise conflict("本店已登记该仓库")
    if not body.id:
        if len(rows) >= 99:
            raise conflict("本店备货仓已达上限")
        return (await insert(work.db, repo.Warehouse(shop=work.store.code, name=name))).id
    warehouse = next((row for row in rows if row.id == body.id), None)
    _check_revision(warehouse, body.revision)
    assert warehouse
    if not body.active and await repo.has_stock(work.db, warehouse):
        raise conflict("仓库仍有实物，请先核对库存")
    warehouse.name = name
    warehouse.active = body.active
    warehouse.revision += 1
    return warehouse.id


async def _supplier(work: Work, body: SupplyUpdate, name: str) -> str:
    """供应商更新覆盖表单资料，保留采购快照，联系方式与备注不进通用审计。"""
    rows = await repo.suppliers(work.db, work.store.code)
    if any(row.name == name and row.id != body.id for row in rows):
        raise conflict("本店已登记该供应商")
    details = {
        key: plain(getattr(body, key), key, optional=True)
        for key in ("contact", "phone", "address", "note")
    }
    secret = work.security.seal(json.dumps(details, ensure_ascii=False))
    if not body.id:
        if len(rows) >= 500:
            raise conflict("本店供应商已达上限")
        return (
            await insert(
                work.db, repo.Supplier(shop=work.store.code, name=name, details_secret=secret)
            )
        ).id
    supplier = next((row for row in rows if row.id == body.id), None)
    _check_revision(supplier, body.revision)
    assert supplier
    supplier.name = name
    supplier.active = body.active
    supplier.details_secret = secret
    supplier.revision += 1
    return supplier.id


async def update(work: Work, body: SupplyUpdate) -> SupplyResponse:
    """回执重放只读当前状态。新增档案一律启用，编辑须携带原档案修订号。"""
    require_manager(work)
    if await work.intent("updateSupply", body):
        return await read(work)
    if bool(body.id) != bool(body.revision) or not body.id and not body.active:
        raise invalid("revision")
    name = plain(body.name, "name")
    if body.kind == "WAREHOUSE":
        key = await _warehouse(work, body, name)
    else:
        key = await _supplier(work, body, name)
    await work.record("updateSupply", key, body, change=f"维护档案 {body.kind}")
    return await read(work)
