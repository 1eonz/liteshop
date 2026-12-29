"""预览授权只返回已保存草稿的受控内容，无法代表签发人员操作门店。"""

from datetime import timedelta
from secrets import token_hex

from pydantic import ValidationError

from qihe.core.errors import conflict, invalid, missing
from qihe.repositories import identity
from qihe.repositories import previews as repo
from qihe.repositories.base import insert, now
from qihe.schemas.common import ResultResponse
from qihe.schemas.previews import PreviewCreate, PreviewOpen, PreviewResponse
from qihe.schemas.store_pages import StoreHome
from qihe.services import store_pages
from qihe.services.access import permissions
from qihe.services.context import Work


async def _layout(work: Work, page_id: int, revision: int) -> StoreHome:
    """先以当前门店版本取草稿，忽略名称，复核图片与非空内容后才能供预览使用。"""
    state = await store_pages.read(work)
    draft = next((page for page in state.pages if page.page_id == page_id), None)
    if not draft or state.revision != revision:
        raise missing()
    try:
        home = StoreHome(page_id=page_id, revision=revision, components=draft.components)
    except ValidationError as error:
        raise invalid("components") from error
    images = await store_pages.pictures(work, draft.components)
    if images is None:
        raise conflict("展示图片已变更，请重新核对")
    home.artworks = images
    return home


async def _current(work: Work, row: repo.StorePreview | None) -> StoreHome:
    """每次读取均复查签发人的登录、在岗与本店设置权限，不复用上次打开结果。"""
    if not row or row.revoked or row.expires_at <= now():
        raise missing()
    pair = await identity.login(work.db, work.store.code, row.login_id, False)
    if (
        not pair
        or pair[0].revoked
        or pair[0].expires_at <= now()
        or "SETTINGS" not in permissions(pair[1])
    ):
        raise missing()
    result = await _layout(work, row.page_id, row.revision)
    result.preview_expires_at = row.expires_at
    return result


async def create(work: Work, body: PreviewCreate) -> PreviewResponse:
    """重放只能取回同一登录下仍有效的原码，不能借请求重试重开五分钟。"""
    assert work.login
    shop = work.store.code
    replay = await work.intent("createStorePreview", body)
    if replay:
        row = await repo.find(work.db, shop, key=replay.resource)
        if not row or row.login_id != work.login.id:
            raise missing()
        await _current(work, row)
        return PreviewResponse(
            id=row.id, code=work.security.open(row.code_secret), expires_at=row.expires_at
        )
    await _layout(work, body.page_id, body.revision)
    code = token_hex(16)
    row = await insert(
        work.db,
        repo.StorePreview(
            shop=shop,
            login_id=work.login.id,
            page_id=body.page_id,
            revision=body.revision,
            code_digest=work.security.digest("store-preview", code),
            code_secret=work.security.seal(code),
            expires_at=min(now() + timedelta(minutes=5), work.login.expires_at),
        ),
    )
    await work.record("createStorePreview", row.id, body, change="签发限时装修预览")
    return PreviewResponse(id=row.id, code=code, expires_at=row.expires_at)


async def revoke(work: Work, key: str) -> ResultResponse:
    """本店管理员可撤销短时授权，重复撤销同一请求不会产生额外操作记录。"""
    if await work.intent("revokeStorePreview", resource=key):
        return ResultResponse()
    row = await repo.find(work.db, work.store.code, key=key, writing=True)
    if not row:
        raise missing()
    row.revoked = True
    row.code_secret = ""
    await work.record("revokeStorePreview", key, resource=key, change="撤销限时装修预览")
    return ResultResponse()


async def read(work: Work, body: PreviewOpen) -> StoreHome:
    """预览为纯读取。幂等调用始终重新核验，未找到、已过期、已撤销不区分原因。"""
    digest = work.security.digest("store-preview", body.code)
    row = await repo.find(work.db, work.store.code, digest=digest)
    return await _current(work, row)
