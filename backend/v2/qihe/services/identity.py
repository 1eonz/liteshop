"""本机与微信身份交换、管理员鉴权、注销和短时专区凭证。"""

from collections.abc import Awaitable
from datetime import timedelta
from typing import cast

from qihe.core.errors import ApiError, conflict, forbidden, invalid, unauthorized
from qihe.core.security import verify_password
from qihe.repositories import identity as repo
from qihe.repositories.base import insert, now
from qihe.schemas.common import ResultResponse, Role
from qihe.schemas.identity import (
    AdminSessionCreate,
    AgeConfirmationCreate,
    AgePassResponse,
    SessionCreate,
    SessionResponse,
)
from qihe.services.access import permissions
from qihe.services.context import Work
from qihe.services.shops import enabled

# 声明最多保留 20 分钟。首次已登录用户使用匿名声明时原子绑定，后续不得跨账号使用。
AGE_SECONDS = 20 * 60
BIND_PASS = """
local owner = redis.call('GET',KEYS[1])
if owner == 'guest' and ARGV[1] ~= 'guest' then
  redis.call('SET',KEYS[1],ARGV[1],'KEEPTTL')
  return 1
end
if owner == ARGV[1] then return 1 end
return 0
"""


def _age_key(work: Work, token: str) -> str:
    """令牌按店铺及核准版本隔离，经营设置改变即失效。"""
    suffix = work.security.digest("age-index", token)
    return f"{work.runtime.config.prefix}age:{work.store.code}:{work.store.revision}:{suffix}"


async def verify_age(work: Work, token: str | None) -> None:
    """无效声明只收窄展示和购买能力，不阻止移除受限购物行及查询历史订单。"""
    # 后台会话不能占用访客声明。营运端查看本店商品有独立权限，不借用买家链路。
    if work.account and work.account.role != "BUYER":
        return
    if token:
        work.age_token = token
        # Redis 的同步/异步共享声明为联合返回值。本应用只实例化 redis.asyncio 客户端。
        binding = cast(
            Awaitable[int],
            work.runtime.cache.eval(
                BIND_PASS, 1, _age_key(work, token), work.login.id if work.login else "guest"
            ),
        )
        work.age_confirmed = bool(await binding)


async def confirm(work: Work, body: AgeConfirmationCreate) -> AgePassResponse:
    """凭据只在 Redis 短期有效，重复意图不延长到期时间或恢复已失效的声明。"""
    if work.account and work.account.role != "BUYER":
        raise forbidden()
    # 停业后允许原买家查看本人的历史订单和投诉，目录与购买仍由店铺开关阻断。
    if not enabled(work, "PRIVATE") and not work.account:
        raise forbidden()
    entry = await work.intent("confirmAge", body)
    fresh = entry is None
    if entry is None:
        entry = await work.record("confirmAge", work.store.code, body, audit=False)
    token = work.security.digest("age-token", entry.id)
    expires = entry.created_at + timedelta(seconds=AGE_SECONDS)
    if fresh:
        await work.runtime.cache.set(
            _age_key(work, token), work.login.id if work.login else "guest", ex=AGE_SECONDS
        )
    await verify_age(work, token)
    if not work.age_confirmed or expires <= now():
        raise conflict("本次声明已失效，请重新确认")
    return AgePassResponse(age_pass=token, expires_at=expires)


async def _limit(work: Work, scope: str, maximum: int) -> None:
    """仅按店铺和入口做分钟级保护，不把账号或密码写入 Redis 键。"""
    key = f"{work.runtime.config.prefix}login:{work.store.code}:{scope}"
    script = "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],60) end; return n"
    count = cast(Awaitable[int], work.runtime.cache.eval(script, 1, key))
    if await count > maximum:
        raise ApiError(429, 42901, "too_many_requests", "操作过于频繁，请稍后重试")


async def _buyer(work: Work, body: SessionCreate) -> repo.Account:
    """同一商店的同一外部身份可找回原订单，微信凭据不返回客户端。"""
    if not body.code.strip():
        raise invalid("code")
    identity = body.code
    if body.mode == "WECHAT":
        async with work.outside():
            identity = await work.channel.exchange(body.code)
    # 同一个 openid 仅在原 AppID 下有意义，迁移应用不能把旧订单绑定给新主体。
    issuer = work.runtime.config.values["WX_APP_ID"] if body.mode == "WECHAT" else "LOCAL"
    subject = work.security.digest(f"buyer:{body.mode}:{issuer}:{work.store.code}", identity)
    account = await repo.find_account(work.db, work.store.code, "BUYER", subject)
    if account:
        return account
    return await insert(
        work.db,
        repo.Account(
            shop=work.store.code,
            role="BUYER",
            subject=subject,
            openid_secret=work.security.seal(identity) if body.mode == "WECHAT" else "",
        ),
    )


async def _admin(work: Work, body: AdminSessionCreate) -> repo.Account:
    """本店运营账号须具有明确岗位并通过 bcrypt 口令校验。"""
    account = await repo.find_account(work.db, work.store.code, "ADMIN", body.username)
    if (
        account is None
        or not permissions(account)
        or not await verify_password(body.password, account.password_hash)
    ):
        raise unauthorized()
    return account


async def login(work: Work, body: SessionCreate | AdminSessionCreate) -> SessionResponse:
    """同一登录重试不会重复消费微信 code。撤销或过期后的原请求不能再签发新会话。"""
    if isinstance(body, SessionCreate) and body.mode != work.runtime.config.mode:
        raise forbidden()
    if isinstance(body, SessionCreate) and body.mode == "WECHAT":
        # 一次性 code 交换期间不占数据库连接。Redis 串行相同请求，成功回执落库后才放行重试。
        await work.db.commit()
        key = f"{work.runtime.config.prefix}exchange:{work.store.code}:{work.request_id}"
        async with work.runtime.cache.lock(key, timeout=30, blocking_timeout=12):
            await work.rejoin()
            response = await _login(work, body)
            await work.db.commit()
            return response
    return await _login(work, body)


async def _login(work: Work, body: SessionCreate | AdminSessionCreate) -> SessionResponse:
    """核对已完成的登录意图，初次通过资格校验才创建会话。"""
    action = "login" if isinstance(body, SessionCreate) else "adminLogin"
    issuer = (
        work.runtime.config.values.get("WX_APP_ID", "")
        if work.runtime.config.mode == "WECHAT"
        else ""
    )
    existing = await work.intent(action, body, issuer)
    if existing:
        await work.authorize(existing.resource, False)
        assert work.account and work.login
        account, session = work.account, work.login
    else:
        await _limit(work, action, 120 if action == "login" else 40)
        account = (
            await _buyer(work, body)
            if isinstance(body, SessionCreate)
            else await _admin(work, body)
        )
        if not account.active:
            raise unauthorized()
        session = await insert(
            work.db, repo.Login(account_id=account.id, expires_at=now() + timedelta(hours=2))
        )
        await work.record(action, session.id, body, issuer, audit=False)
        if account.role == "ADMIN":
            await repo.audit(
                work.db,
                work.store.code,
                account.id,
                action,
                work.store.code,
                str(work.request_id),
                operator=account.subject,
                change="运营账号登录",
            )
    return SessionResponse(
        access_token=work.security.token(session.id, work.store.code, session.expires_at),
        expires_at=session.expires_at,
        role=cast(Role, account.role),
    )


async def logout(work: Work) -> ResultResponse:
    """只撤销本次会话；已撤销时仅允许原请求重试。"""
    login = work.login
    if login is None:
        raise unauthorized()
    if not await work.intent("logout", resource=login.id):
        if login.revoked:
            raise unauthorized()
        login.revoked = True
        await work.record("logout", work.store.code, resource=login.id, audit=False)
    return ResultResponse()
