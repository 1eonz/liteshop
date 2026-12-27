"""容器内只读验收。核对原库与独立恢复库的表、约束、索引、订单密文和批次，不打印明细。"""

import hashlib
import re
from dataclasses import dataclass

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection, create_async_engine

from qihe.core.config import Settings
from qihe.core.deployment import UPGRADE_FROM
from qihe.core.security import Security
from qihe.schemas.checkout import Address

COPY_NAME = re.compile(r"qihe_restore_[0-9a-f]{32}")

# 使用系统表读取实际存在的结构，能复核尚未升级的 0004 与 0005，不尝试用新 ORM 补齐旧列。
_STRUCTURE = """
    SELECT tablename, indexname, indexdef FROM pg_indexes WHERE schemaname = 'public'
    UNION ALL
    SELECT conrelid::regclass::text, conname, pg_get_constraintdef(oid)
    FROM pg_constraint WHERE connamespace = 'public'::regnamespace
    ORDER BY 1,2,3
"""


# PostgreSQL 16 把初建时的 varchar[] 整体转换在 pg_restore 时展开为逐个常量转换。
# 仅在预期的大写枚举常量数组上展开，保留常量内容、顺序、操作符和其他所有约束原文。
_OPTION = r"'[A-Z0-9_]+'::character varying"
_ENUM_CAST = re.compile(rf"\(ARRAY\[({_OPTION}(?:, {_OPTION})*)\]\)::text\[\]")


def expand_cast(match: re.Match[str]) -> str:
    """将已识别的枚举数组转换展开为恢复后的标准表达式，不消除其他类型转换。"""
    members = (f"({item})::text" for item in match.group(1).split(", "))
    return "ARRAY[" + ", ".join(members) + "]"


def definition(value: str) -> str:
    """校验 CHECK 时兼容 PostgreSQL 等价重写，索引及其他约束必须逐字相同。"""
    return _ENUM_CAST.sub(expand_cast, value) if value.startswith("CHECK (") else value


@dataclass(frozen=True, repr=False)
class Snapshot:
    """仅在进程内比较摘要。命令行只输出可公开的版本和合成样单汇总。"""

    revision: str
    tables: int
    orders: int
    locked: int
    signature: bytes


async def audit_orders(db: AsyncConnection, config: Settings) -> int:
    """逐单验证收货地址能用当前密钥打开，同时核实历史应用及商户绑定，严禁自动修补。"""
    security = Security(config)
    rows = await db.stream(
        text("SELECT mode, wechat_app_id, wechat_merchant_id, address_secret FROM orders")
    )
    count = 0
    async for mode, app, merchant, token in rows:
        if (
            mode != config.mode
            or app != config.values.get("WX_APP_ID")
            or merchant != config.values.get("WX_MERCHANT_ID")
        ):
            raise RuntimeError("历史交易渠道需人工核实")
        Address.model_validate_json(security.open(token))
        count += 1
    return count


async def snapshot(config: Settings, copy: str = "") -> Snapshot:
    """只连接固定容器库或本轮生成的恢复副本。在一个只读快照内逐行比对，不输出密文与摘要。"""
    if config.profile == "HOST" or (copy and not COPY_NAME.fullmatch(copy)):
        raise ValueError("只允许独立容器数据与新建恢复库")
    url = config.database.set(database=copy) if copy else config.database
    engine = create_async_engine(url, hide_parameters=True)
    try:
        async with engine.begin() as db:
            await db.execute(text("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY"))
            revision = (await db.scalars(text("SELECT version_num FROM alembic_version"))).one()
            if revision not in UPGRADE_FROM:
                raise ValueError("未核准的迁移版本")
            names = (
                await db.scalars(
                    text(
                        "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename"
                    )
                )
            ).all()
            # 结构、行内容和表边界都计入摘要。行数较大时由数据库排序，客户端按游标读取。
            signature = hashlib.sha256()
            for table, name, body in await db.execute(text(_STRUCTURE)):
                signature.update(repr((table, name, definition(body))).encode())
            for name in names:
                if not re.fullmatch(r"[a-z_][a-z0-9_]*", name):
                    raise ValueError("发现未识别的数据表")
                signature.update(name.encode() + b"\0")
                rows = await db.stream_scalars(
                    text(f'SELECT to_jsonb(t)::text FROM public."{name}" t ORDER BY 1')
                )
                async for line in rows:
                    signature.update(line.encode() + b"\n")
            orders = await audit_orders(db, config)
            locked = await db.scalar(text("SELECT COALESCE(sum(locked),0) FROM batches"))
            return Snapshot(revision, len(names), orders, int(locked or 0), signature.digest())
    finally:
        await engine.dispose()


async def verify(config: Settings, copy: str, compare: bool) -> None:
    """独立校验历史备份。仅停写窗口的演练才比较现库，避免把备份后发生的新订单当成恢复差异。"""
    recovered = await snapshot(config, copy)
    if compare and recovered != await snapshot(config):
        raise RuntimeError("副本与当前库不一致")
    result = f"schema={recovered.revision} tables={recovered.tables}"
    if config.profile == "DRILL":
        result += f" orders={recovered.orders} locked={recovered.locked}"
    print(result)
