"""预览授权只返回已保存草稿的受控内容，无法代表签发人员操作门店。"""

import asyncio
from base64 import b64encode
from datetime import timedelta
from io import BytesIO
from secrets import token_hex
from struct import error as StructError

from PIL import Image
from pydantic import ValidationError

from qihe.core.errors import conflict, forbidden, invalid, missing, upstream
from qihe.platform.mini_program import TRIAL_MAX_BYTES, TRIAL_SIDE
from qihe.repositories import identity
from qihe.repositories import previews as repo
from qihe.repositories.base import insert, now
from qihe.schemas.common import ResultResponse
from qihe.schemas.previews import PreviewCreate, PreviewImageResponse, PreviewOpen, PreviewResponse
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


def _jpeg(data: bytes) -> str:
    """在工作线程完整解码小程序码并仅保留像素。重新编码时不缩放图案或复制附加元数据。"""
    if len(data) > TRIAL_MAX_BYTES or not data.endswith(b"\xff\xd9"):
        raise upstream()
    try:
        with Image.open(BytesIO(data), formats=["JPEG"]) as source:
            if source.size != (TRIAL_SIDE, TRIAL_SIDE) or getattr(source, "is_animated", False):
                raise upstream()
            source.load()
            with BytesIO() as normalized:
                source.convert("RGB").save(normalized, "JPEG", quality=95, subsampling=0)
                if normalized.tell() > TRIAL_MAX_BYTES:
                    raise upstream()
                return b64encode(normalized.getvalue()).decode("ascii")
    except (
        OSError,
        ValueError,
        SyntaxError,
        OverflowError,
        StructError,
        Image.DecompressionBombError,
    ):
        raise upstream() from None


async def _issuer(work: Work, key: str) -> repo.StorePreview:
    """取图比读取布局严格，必须是本店原签发会话，微信应用与商户绑定都已核准。"""
    row = await repo.find(work.db, work.store.code, key=key)
    if not work.login or not row or row.login_id != work.login.id:
        raise missing()
    await _current(work, row)
    # 工作单元在入场及事务重入时已按配置比对绑定。此处连无绑定的离线旧店也不放行。
    if (
        work.runtime.config.mode != "WECHAT"
        or work.store.demonstration
        or not work.store.wechat_app_id
        or not work.store.wechat_merchant_id
    ):
        raise forbidden()
    return row


async def trial_code(work: Work, key: str) -> PreviewImageResponse:
    """只为已有授权取一次体验版图，不刷新期限；返回前重读授权，禁止复用已撤销的结果。"""
    row = await _issuer(work, key)
    scene = work.security.open(row.code_secret)
    # 同一授权避免并发向微信取图。渠道与图片解码不持有数据库连接或行锁。
    await work.reserve_channel("trial-code", row.id)
    async with work.outside():
        data = await work.channel.trial_code(scene)
        async with work.runtime.image_slots:
            image = await asyncio.to_thread(_jpeg, data)
    current = await _issuer(work, key)
    await work.audit("getPreviewWechatCode", current.id, "读取体验版装修预览图")
    return PreviewImageResponse(image_data=image, expires_at=current.expires_at)
