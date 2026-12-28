"""上传只接受裸图数据，图片键和归一化结果由服务端生成。"""

from typing import Literal

from pydantic import Field

from qihe.schemas.common import Department, Input, Output, Reference


class ArtworkCreate(Input):
    """请求体的字符串上限对应 768 KiB 的二进制原图。"""

    department: Department
    mime: Literal["image/jpeg", "image/png"]
    content: str = Field(min_length=4, max_length=1048576)


class ArtworkResponse(Output):
    """仅返回重新编码的 JPEG，无原件路径、文件名或定位信息。"""

    department: Department
    image_key: Reference
    image_data: str = Field(min_length=4, max_length=32768)
