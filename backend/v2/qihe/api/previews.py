"""装修预览路由。仅授权店长可签发，打开必须提供本店未撤回的场景码。"""

from fastapi import APIRouter

from qihe.api.dependencies import Admin, Identifier, Public
from qihe.schemas.common import ResultResponse, Success
from qihe.schemas.previews import PreviewCreate, PreviewImageResponse, PreviewOpen, PreviewResponse
from qihe.schemas.store_pages import StoreHome
from qihe.services import previews

router = APIRouter()


@router.post("/admin/store-previews", operation_id="createStorePreview")
async def create_preview(work: Admin, body: PreviewCreate) -> Success[PreviewResponse]:
    """签发当前本店草稿的短时使用权。"""
    return work.success(await previews.create(work, body))


@router.delete("/admin/store-previews/{previewId}", operation_id="revokeStorePreview")
async def revoke_preview(work: Admin, previewId: Identifier) -> Success[ResultResponse]:
    """按预览编号撤销，不能以场景码撤销。"""
    return work.success(await previews.revoke(work, previewId))


@router.get("/admin/store-previews/{previewId}/wechat-code", operation_id="getPreviewWechatCode")
async def trial_code(work: Admin, previewId: Identifier) -> Success[PreviewImageResponse]:
    """仅由签发会话获取原授权对应的微信体验版小程序码。"""
    return work.success(await previews.trial_code(work, previewId))


@router.post("/store-previews", operation_id="openStorePreview")
async def open_preview(work: Public, body: PreviewOpen) -> Success[StoreHome]:
    """仅返回有效布局、公开图片和截止时刻。"""
    return work.success(await previews.read(work, body))
