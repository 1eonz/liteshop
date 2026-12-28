"""商品图解码在后台线程执行。先查尺寸和图片签名，再把单帧像素写到全新的 JPEG。"""

from base64 import b64decode, b64encode
from io import BytesIO
from struct import error as StructError

from PIL import Image, ImageOps

from qihe.core.errors import invalid
from qihe.schemas.artwork import ArtworkCreate

# 约束总像素与单边，防止超长图和小文件中的超大位图耗尽解码内存。
MAX_PIXELS = 4096 * 2048
MAX_SIDE = 4096
MAX_IMAGE_BYTES = 24 * 1024


def _encode(source: Image.Image) -> str:
    """保留朝向，透明区域铺白底，不复制 EXIF、ICC 等附件。按尺寸与画质逐步限制传输量。"""
    upright = ImageOps.exif_transpose(source)
    upright.thumbnail((640, 640), Image.Resampling.LANCZOS)
    rgba = upright.convert("RGBA")
    photo = Image.new("RGB", rgba.size, "white")
    photo.paste(rgba, mask=rgba.getchannel("A"))
    for side, quality in ((640, 85), (480, 78), (384, 70), (256, 68), (192, 60)):
        photo.thumbnail((side, side), Image.Resampling.LANCZOS)
        with BytesIO() as buffer:
            photo.save(buffer, format="JPEG", quality=quality, optimize=True)
            if buffer.tell() <= MAX_IMAGE_BYTES:
                return b64encode(buffer.getvalue()).decode("ascii")
    raise invalid("content")


def normalize(body: ArtworkCreate) -> str:
    """仅解码声称的 JPEG 或 PNG 类型，拒绝非标准编码、动图、损坏内容与超限文件。"""
    try:
        data = b64decode(body.content, validate=True)
        if len(data) > 768 * 1024 or b64encode(data).decode("ascii") != body.content:
            raise invalid("content")
        expected = "PNG" if body.mime == "image/png" else "JPEG"
        with Image.open(BytesIO(data), formats=(expected,)) as probe:
            if (
                probe.width * probe.height > MAX_PIXELS
                or max(probe.size) > MAX_SIDE
                or getattr(probe, "is_animated", False)
            ):
                raise invalid("content")
            probe.verify()
        # verify 会关闭流。重新打开并要求像素完整解码，不能只看图片头或扩展名。
        with Image.open(BytesIO(data), formats=(expected,)) as image:
            image.load()
            return _encode(image)
    except (
        OSError,
        ValueError,
        SyntaxError,
        OverflowError,
        StructError,
        Image.DecompressionBombError,
    ) as exc:
        raise invalid("content") from exc
