"""每个 HTTP 请求或定时操作建立独立工作单元，服务统一掌握提交和回滚。"""

import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from uuid import UUID

import structlog
from pydantic import BaseModel
from redis.asyncio.lock import Lock
from redis.exceptions import RedisError
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from qihe.core.config import Settings
from qihe.core.database import cache, database
from qihe.core.errors import conflict, forbidden, missing, unauthorized
from qihe.core.incidents import Incidents, destination
from qihe.core.publication import DEMO_ARTWORK, approved
from qihe.core.security import Security
from qihe.platform.channel import Channel
from qihe.repositories import identity as repo
from qihe.repositories.base import insert, now
from qihe.schemas.common import Success
from qihe.services.access import permissions


class Runtime:
    """按应用生命周期共享连接池和渠道实例。演示环境始终没有外部渠道。"""

    def __init__(self, config: Settings, channel: Channel | None = None) -> None:
        """只有微信模式能注入外部能力，其余配置一律拒绝。"""
        if (config.mode == "WECHAT") != (channel is not None):
            raise RuntimeError("渠道与运行模式不匹配")
        self.config = config
        self.incidents = Incidents(
            destination(config.profile, config.values.get("QIHE_SENTRY_DSN", ""))
        )
        self.security = Security(config)
        self.channel = channel
        # 图片转换有独立并发上限，避免高分辨率图片同时解码占满进程内存。
        self.image_slots = asyncio.Semaphore(2)
        self.artwork = approved(config.values.get("QIHE_APPROVED_ARTWORK", ""))
        self.engine = database(config)
        self.sessions = async_sessionmaker(self.engine, expire_on_commit=False)
        self.cache = cache(config)

    async def close(self) -> None:
        """退出时释放 Redis 和数据库连接，避免悬挂事务。"""
        await self.incidents.close()
        await self.cache.aclose()
        await self.engine.dispose()


@dataclass
class Work:
    """本次请求已核实的权限、店铺条件与一次数据库事务。"""

    runtime: Runtime
    db: AsyncSession
    store: repo.Store
    request_id: UUID
    account: repo.Account | None = None
    login: repo.Login | None = None
    age_confirmed: bool = False
    age_token: str | None = field(default=None, repr=False)
    leases: dict[str, Lock] = field(default_factory=dict, repr=False)

    async def reserve_channel(self, domain: str, resource: str) -> None:
        """事务外调用前抢占短租约，不能持有数据库锁等待另一笔网络请求。"""
        key = f"{self.runtime.config.prefix}channel:{self.store.code}:{domain}:{resource}"
        if key in self.leases:
            return
        # 120 秒覆盖多次查单和关单的超时预算。进程意外退出后 Redis 自动释放。
        lock = Lock(self.runtime.cache, key, timeout=120, blocking=False)
        if not await lock.acquire():
            raise conflict("正在核对原单，请稍后查询")
        self.leases[key] = lock

    async def release_channels(self) -> None:
        """最终结果提交后才释放租约。Redis 暂时不可用时依靠租期到期，不能反转已提交的交易。"""
        for lock in self.leases.values():
            try:
                await lock.release()
            except RedisError:
                structlog.get_logger().warning(
                    "channel_unlock_deferred", request_id=str(self.request_id), user_id=self.actor
                )

    @property
    def actor(self) -> str:
        """未登录请求按匿名意图去重，不能用于查询用户私有记录。"""
        return self.account.id if self.account else "guest"

    @property
    def artwork(self) -> dict[str, frozenset[str]]:
        """只有演示店及受控的微信离线专库可使用演示素材。"""
        if self.store.demonstration or (
            self.runtime.config.test_schema and not self.store.wechat_app_id
        ):
            return DEMO_ARTWORK
        return self.runtime.artwork.get(self.store.code, {})

    @property
    def security(self) -> Security:
        """只向业务暴露必要的加密与签发能力。"""
        return self.runtime.security

    @property
    def channel(self) -> Channel:
        """防止本机数据、缺失配置或切换模式的订单接入真实收单。"""
        if self.runtime.channel is None or self.store.demonstration:
            raise forbidden()
        return self.runtime.channel

    def success[T: BaseModel](self, data: T) -> Success[T]:
        """构造统一成功信封，禁止直接返回 ORM 对象。"""
        return Success(data=data, request_id=self.request_id)

    async def audit(self, action: str, resource: str, change: str = "") -> None:
        """记录已通过校验的操作，无正文和平台凭证。"""
        await repo.audit(
            self.db,
            self.store.code,
            self.actor,
            action,
            resource,
            str(self.request_id),
            operator=self.account.subject if self.account and self.account.role == "ADMIN" else "",
            change=change,
        )

    async def intent(
        self, action: str, body: BaseModel | None = None, resource: str = ""
    ) -> repo.Receipt | None:
        """同一标识碰到不同目标或输入即报冲突，命中后仍由服务按现状返回。"""
        digest = self._fingerprint(body, resource)
        receipt = await repo.receipt(
            self.db, self.store.code, self.actor, action, str(self.request_id)
        )
        if receipt and receipt.digest != digest:
            raise conflict("该请求标识已用于其他内容，请重新确认")
        return receipt

    def _fingerprint(self, body: BaseModel | None, resource: str) -> str:
        """对经校验的规范字段顺序计算摘要，避免保存原始业务资料。"""
        content = body.model_dump_json() if body else ""
        return self.security.digest("intent", f"{resource}\0{content}")

    async def record(
        self,
        action: str,
        result: str,
        body: BaseModel | None = None,
        resource: str = "",
        *,
        audit: bool = True,
        change: str = "",
    ) -> repo.Receipt:
        """回执与资源同事务，默认只把内部引用写入审计，登录与声明不记录令牌。"""
        row = repo.Receipt(
            shop=self.store.code,
            actor=self.actor,
            action=action,
            client_request_id=str(self.request_id),
            digest=self._fingerprint(body, resource),
            resource=result,
        )
        await insert(self.db, row)
        if audit:
            await self.audit(action, result, change)
        return row

    @asynccontextmanager
    async def outside(self) -> AsyncIterator[None]:
        """先提交已生成的单号并释放数据库锁，再做外部 I/O。返回后调用方必须重读业务行。"""
        await self.db.commit()
        try:
            yield
        finally:
            # 等待渠道期间可能登出、换店铺经营范围或撤销声明，旧授权不能延续。
            await self.rejoin()

    async def rejoin(self) -> None:
        """重新建立事务并按最初顺序取得店铺、身份和当前有效的临时声明。"""
        store = await repo.store(self.db, self.store.code)
        if store is None:
            raise missing()
        verify_store(self.runtime.config, store)
        self.store = store
        if self.login:
            await self.authorize(self.login.id, True)
        if self.age_token:
            from qihe.services.identity import verify_age

            await verify_age(self, self.age_token)

    async def authorize(self, session_id: str, writing: bool, allow_revoked: bool = False) -> None:
        """鉴权同时读取会话和当前账号，注销重试只能用于核对原注销意图。"""
        row = await repo.login(self.db, self.store.code, session_id, writing)
        if row is None:
            raise unauthorized()
        login, account = row
        if not account.active or login.expires_at <= now() or (login.revoked and not allow_revoked):
            raise unauthorized()
        if account.role == "ADMIN" and not permissions(account):
            raise unauthorized()
        self.login = login
        self.account = account


def verify_store(config: Settings, store: repo.Store) -> None:
    """按店核对渠道绑定，原有离线测试夹具只在显式隔离 schema 内允许未绑定身份。"""
    if config.mode == "DISABLED":
        return
    if (config.mode == "LOCAL") != store.demonstration:
        raise forbidden()
    if config.mode != "WECHAT":
        return
    if config.test_schema and not store.wechat_app_id and not store.wechat_merchant_id:
        return
    if (
        not store.wechat_app_id
        or not store.wechat_merchant_id
        or store.wechat_app_id != config.values.get("WX_APP_ID")
        or store.wechat_merchant_id != config.values.get("WX_MERCHANT_ID")
    ):
        raise forbidden()


@asynccontextmanager
async def unit(
    runtime: Runtime, shop: str, request_id: UUID, editing: bool = False
) -> AsyncIterator[Work]:
    """响应发送前提交，异常连同占用和防重回执一起回滚，已落实的渠道检查点除外。"""
    async with runtime.sessions() as session:
        work = None
        try:
            store = await repo.store(session, shop, editing)
            if store is None:
                raise missing()
            # 演示资料与正式模式互斥，切换环境绝不自动沿用旧店配置。
            verify_store(runtime.config, store)
            work = Work(runtime, session, store, request_id)
            yield work
            await session.commit()
        except BaseException:
            await session.rollback()
            raise
        finally:
            if work is not None:
                await work.release_channels()
