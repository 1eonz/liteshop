"""商品图片只开放给具有本店编辑权限的商家会话。"""

from fastapi import APIRouter

from qihe.api.dependencies import Admin, Identifier, Page
from qihe.schemas.artwork import ArtworkCreate, ArtworkResponse
from qihe.schemas.common import Department, PageResponse, ResultResponse, Success
from qihe.services import artwork

router = APIRouter(prefix="/admin")


@router.get("/artworks", operation_id="listArtworks")
async def list_artworks(
    work: Admin, page: Page, department: Department | None = None
) -> Success[PageResponse[ArtworkResponse]]:
    """按类目分页读取上传图库。"""
    return work.success(await artwork.gallery(work, page, department))


@router.post("/artworks", operation_id="uploadArtwork")
async def upload_artwork(work: Admin, body: ArtworkCreate) -> Success[ArtworkResponse]:
    """核验原图并只保存规范化版本。"""
    return work.success(await artwork.upload(work, body))


@router.delete("/artworks/{imageKey}", operation_id="archiveArtwork")
async def archive_artwork(work: Admin, imageKey: Identifier) -> Success[ResultResponse]:
    """停用当前未被引用的本店素材。"""
    return work.success(await artwork.archive(work, imageKey))
