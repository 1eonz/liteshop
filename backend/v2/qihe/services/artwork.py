"""商家素材管理。写操作沿用同一意图回执，重放仍检查当前可见性。"""

import asyncio
from typing import cast

from qihe.core.errors import conflict, missing
from qihe.repositories import artwork as repo
from qihe.repositories.base import identifier, insert
from qihe.schemas.artwork import ArtworkCreate, ArtworkResponse
from qihe.schemas.common import Department, PageResponse, PaginationQuery, ResultResponse
from qihe.services.context import Work
from qihe.services.image_processing import normalize


def preview(row: repo.Artwork) -> ArtworkResponse:
    """商家可预览规范化后的图片，响应与公开商品使用同一份像素。"""
    return ArtworkResponse(
        department=cast(Department, row.department), image_key=row.id, image_data=row.image_data
    )


async def gallery(
    work: Work, page: PaginationQuery, department: Department | None
) -> PageResponse[ArtworkResponse]:
    """只查本店有效商品图，部署清单中的图片仍由客户端随包展示。"""
    rows, total = await repo.available(work.db, work.store.code, department, page.offset, page.size)
    return page.response([preview(row) for row in rows], total)


async def upload(work: Work, body: ArtworkCreate) -> ArtworkResponse:
    """成功后仅留重新编码的图片和请求摘要。入库前将解码移出事件循环。"""
    replay = await work.intent("uploadArtwork", body)
    if replay:
        previous = await repo.current(work.db, work.store.code, replay.resource)
        if not previous:
            raise missing()
        return preview(previous)
    async with work.runtime.image_slots:
        image = await asyncio.to_thread(normalize, body)
    # 下划线与随包素材键的字符范围互斥，杜绝错误回退到另一种图片来源。
    row = await insert(
        work.db,
        repo.Artwork(
            id="img_" + identifier(),
            shop=work.store.code,
            department=body.department,
            image_data=image,
        ),
    )
    await work.record("uploadArtwork", row.id, body, change="新增商品图片")
    return preview(row)


async def archive(work: Work, key: str) -> ResultResponse:
    """在与商品编辑相同的门店锁下核查引用，撤回请求重放不应再次变更。"""
    if await work.intent("archiveArtwork", resource=key):
        return ResultResponse()
    row = await repo.current(work.db, work.store.code, key)
    if not row:
        raise missing()
    if await repo.referenced(work.db, work.store.code, key):
        raise conflict("商品或装修方案仍在使用，请先更换图片")
    row.active = False
    await work.record("archiveArtwork", key, resource=key, change="停用商品图片")
    return ResultResponse()
