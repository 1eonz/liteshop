"""独立开店服务，仅供受控命令调用，无 HTTP 建店入口。"""

import re
from uuid import uuid4

from pydantic import TypeAdapter, ValidationError
from sqlalchemy.ext.asyncio import async_sessionmaker

from qihe.core.config import Settings
from qihe.core.database import database
from qihe.core.deployment import release_shops
from qihe.core.publication import plain
from qihe.core.security import hash_password
from qihe.repositories import identity as repo
from qihe.repositories.base import insert, lock_key, now
from qihe.schemas.staff import Password, Username
from qihe.services.channel_scope import identity


async def open_shop(config: Settings, code: str, name: str, username: str, password: str) -> None:
    """新店和店主同事务落库。空库不代填资质和商品，既有门店、环境冲突或无效凭据均拒绝。"""
    if config.mode not in ("LOCAL", "WECHAT") or not re.fullmatch(r"[a-z0-9-]{1,40}", code):
        raise ValueError("请核对渠道模式和店号")
    if config.profile == "RELEASE" and code not in release_shops(config.values):
        raise ValueError("开店前请核对小程序门店清单")
    if not name.strip() or len(name) > 80:
        raise ValueError("请核对门店名称")
    try:
        TypeAdapter(Username).validate_python(username)
        TypeAdapter(Password).validate_python(password)
    except ValidationError:
        raise ValueError("请核对店主账号和口令要求") from None
    app_id, merchant = identity(config) if config.mode == "WECHAT" else (None, None)
    engine = database(config)
    try:
        async with async_sessionmaker(engine).begin() as db:
            # 与导入演示资料共用同一互斥键，防止并发执行导致新店混入样品或演示账号。
            await lock_key(db, "qihe-seed")
            if await repo.store(db, code, True) is not None:
                raise ValueError("该门店已存在，不允许覆盖")
            if await repo.conflicting_store(db, config.mode == "LOCAL", app_id, merchant):
                raise ValueError("现有门店与本次经营环境或渠道不一致")
            db.add(
                repo.Store(
                    code=code,
                    name=plain(name, "name"),
                    demonstration=config.mode == "LOCAL",
                    wechat_app_id=app_id,
                    wechat_merchant_id=merchant,
                    private_allowed=False,
                    otc_allowed=False,
                    private_enabled=False,
                    otc_enabled=False,
                    pharmacist_on_duty=False,
                    licensed_until=now(),
                    qualification="",
                    customer_phone="",
                    pharmacy_notice="",
                )
            )
            await db.flush()
            owner = await insert(
                db,
                repo.Account(
                    shop=code,
                    role="ADMIN",
                    subject=username,
                    position="OWNER",
                    password_hash=await hash_password(password),
                ),
            )
            await repo.audit(
                db,
                code,
                owner.id,
                "openStore",
                code,
                str(uuid4()),
                operator=username,
                change="创建空白门店与店主",
            )
    finally:
        await engine.dispose()
