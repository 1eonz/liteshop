"""签发与打开预览所需最小输入，禁止调用方自行延长有效期。"""

from datetime import datetime

from pydantic import Field

from qihe.schemas.common import Input, Output, Reference, Revision


class PreviewCreate(Input):
    """必须指向已经保存的本店页面与装修版本。"""

    page_id: Revision
    revision: Revision


class PreviewOpen(Input):
    """场景码仅存在于请求体，不透传为业务身份或跳转地址。"""

    code: str = Field(pattern=r"^[a-f0-9]{32}$")


class PreviewResponse(Output):
    """提供一次签发的编号、短时授权与截止时刻。"""

    id: Reference
    code: str
    expires_at: datetime


class PreviewImageResponse(Output):
    """仅用于当前窗口的微信体验版预览图，截止时间沿用原授权。"""

    # 512 KiB JPEG 按每三字节编码为四字符并补齐末尾，禁止在调试输出中展示内容。
    image_data: str = Field(min_length=1, max_length=699052, repr=False)
    expires_at: datetime
