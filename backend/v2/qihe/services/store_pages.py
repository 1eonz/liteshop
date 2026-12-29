"""商城首页装修用例。草稿、发布、回退与操作回执共用事务，公开访问只读取已发布列。"""

from pydantic import ValidationError

from qihe.core.errors import conflict, invalid, missing
from qihe.core.publication import plain
from qihe.repositories import artwork
from qihe.repositories import store_pages as repo
from qihe.schemas.artwork import ArtworkResponse
from qihe.schemas.store_pages import (
    StoreBlock,
    StoreDraft,
    StoreHome,
    StorePagesResponse,
    StorePagesUpdate,
)
from qihe.services.context import Work


async def pictures(work: Work, blocks: list[StoreBlock]) -> list[ArtworkResponse] | None:
    """每次按已验证布局批量取本店公开图，缺失或受限类目时拒绝整份布局。"""
    keys = list(dict.fromkeys(block.image_key for block in blocks if block.type == "ARTWORK_AD"))
    pictures = await artwork.selected(work.db, work.store.code, keys)
    if any(("DAILY", key) not in pictures for key in keys):
        return None
    return [
        ArtworkResponse(department="DAILY", image_key=key, image_data=pictures[("DAILY", key)])
        for key in keys
    ]


async def home(work: Work) -> StoreHome | None:
    """仅返回当前版本认识的安全配置。未知版本或损坏快照不应影响门店公示和原单服务。"""
    value = await repo.published(work.db, work.store.code)
    if value is None:
        return None
    try:
        layout = StoreHome.model_validate(value)
        images = await pictures(work, layout.components)
        if images is None:
            return None
        # 始终替换快照携带的内容，图片只来自本次已授权的图库读取。
        layout.artworks = images
        layout.preview_expires_at = None
        return layout
    except ValidationError:
        # 不跳过单个失败区块，也不回显完整配置。编辑端保留冲突提示供运营核对。
        return None


def _state(row: repo.StorePages | None) -> StorePagesResponse:
    """按版本解读持久化记录。空店只读不插入，不兼容时阻止编辑器覆盖原有内容。"""
    if row is None:
        return StorePagesResponse(revision=1, pages=[], published=None, previous=None)
    try:
        return StorePagesResponse.model_validate(row, from_attributes=True)
    except ValidationError as error:
        raise conflict("装修配置与当前版本不兼容，请联系管理员核对") from error


async def read(work: Work) -> StorePagesResponse:
    """每个管理请求只读取当前工作单元所属的店铺。"""
    return _state(await repo.current(work.db, work.store.code))


def _draft(body: StorePagesUpdate, page_id: int) -> StoreDraft:
    """仅用于新建和覆盖草稿，名称保持纯文本，不能把运营输入写入对客快照。"""
    assert body.name is not None and body.components is not None
    return StoreDraft(page_id=page_id, name=plain(body.name, "name"), components=body.components)


def _rotate(state: StorePagesResponse, target: StoreHome | None) -> None:
    """切换时仅保留原首页作为上一版。回退生成新的生效修订号，不改变原始草稿。"""
    state.previous = state.published
    state.published = target


def _apply(state: StorePagesResponse, body: StorePagesUpdate) -> int:
    """修改本次请求独有的快照，返回审计所需页面号。冲突时不落库，不消费修订号。"""
    if body.action == "CREATE":
        if len(state.pages) >= 20:
            raise conflict("本店已有 20 个页面，请先删除不再使用的草稿")
        # 每店修订号单调递增，删除后不会重用旧页编号。
        state.pages.append(_draft(body, state.revision))
        return state.revision
    if body.action == "WITHDRAW":
        if state.published is None:
            raise conflict("当前已使用固定首页，无需撤回")
        withdrawn = state.published.page_id
        _rotate(state, None)
        return withdrawn
    if body.action == "RESTORE":
        if state.previous is None:
            raise conflict("没有可恢复的上一版首页")
        restored = state.previous.model_copy(update={"revision": state.revision})
        _rotate(state, restored)
        return restored.page_id

    page = next((item for item in state.pages if item.page_id == body.page_id), None)
    if page is None:
        raise missing()
    if body.action == "SAVE":
        state.pages[state.pages.index(page)] = _draft(body, page.page_id)
    elif body.action == "DELETE":
        if state.published and state.published.page_id == page.page_id:
            raise conflict("请先撤回或切换当前首页")
        if state.previous and state.previous.page_id == page.page_id:
            state.previous = None
        state.pages.remove(page)
    else:
        # 只从已经校验的草稿复制内容，不接受发布请求夹带临时素材或页面名称。
        assert body.action == "PUBLISH"
        try:
            published = StoreHome(
                page_id=page.page_id, revision=state.revision, components=page.components
            )
        except ValidationError as error:
            raise invalid("components") from error
        _rotate(state, published)
    return page.page_id


_ACTIONS = {
    "CREATE": "新建草稿",
    "SAVE": "保存草稿",
    "DELETE": "删除草稿",
    "PUBLISH": "发布首页",
    "RESTORE": "恢复上一版首页",
    "WITHDRAW": "撤回首页",
}


async def update(work: Work, body: StorePagesUpdate) -> StorePagesResponse:
    """店铺锁早于账号锁取得。相同意图先查回执，再比较版本，回包丢失时不重复发布。"""
    row = await repo.current(work.db, work.store.code)
    state = _state(row)
    if await work.intent("updateStorePages", body):
        return state
    if body.revision != state.revision:
        raise conflict("门店装修已更新，请重新读取后确认")
    state.revision += 1
    page_id = _apply(state, body)
    if body.action in ("CREATE", "SAVE"):
        assert body.components is not None
        if await pictures(work, body.components) is None:
            raise invalid("components")
    if body.action in ("PUBLISH", "RESTORE"):
        assert state.published is not None
        if await pictures(work, state.published.components) is None:
            raise conflict("公开图片已不可用，请重新选图")
    repo.save(work.db, work.store.code, row, state)
    await work.record(
        "updateStorePages",
        str(page_id),
        body,
        change=f"{_ACTIONS[body.action]}，装修版本 {state.revision}",
    )
    return state
