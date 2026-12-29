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
