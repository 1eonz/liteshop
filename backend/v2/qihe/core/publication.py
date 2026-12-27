"""目录展示、交易复核和运营统计共用的资料清单，列名只来自本地代码。"""

import json
import re

from qihe.core.errors import invalid

# 演示素材按监管类目划分，新商品不得借用其他类目的图片。
ARTWORK = frozenset(
    {"towel", "bottle", "mask", "pouch", "massage", "ring", "vitamin", "ointment", "lozenge"}
)
COMMON_FIELDS = ("title", "subtitle", "description", "return_policy")
DEPARTMENT_FIELDS = {
    "DAILY": (),
    "PRIVATE": ("warning",),
    "OTC": ("warning", "approval_no", "manufacturer", "instructions"),
}

# PostgreSQL btrim 默认只去普通空格，显式覆盖 Python str.strip 使用的 Unicode 空白。
WHITESPACE = (
    "\t\n\v\f\r\x1c\x1d\x1e\x1f \x85\xa0\u1680\u2000\u2001\u2002\u2003\u2004"
    "\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000"
)


DEMO_ARTWORK = {
    "DAILY": frozenset(("towel", "bottle", "mask", "pouch")),
    "PRIVATE": frozenset(("massage", "ring")),
    "OTC": frozenset(("vitamin", "ointment", "lozenge")),
}


def plain(value: str, field: str, *, optional: bool = False) -> str:
    """面向买家的资料只支持纯文本，剔除首尾空白并拒绝控制字符、标记、协议和链接。"""
    clean = value.strip()
    if (not clean and not optional) or re.search(
        r"[\x00-\x08\x0b\x0c\x0e-\x1f<>]|(?:https?|ftp|javascript|data|mailto|file|wxfile)\s*:|//|www\.|\b[a-z0-9-]+\.(?:com|net|cn|org|io)\b",
        clean,
        re.IGNORECASE,
    ):
        raise invalid(field)
    return clean


def approved(value: str) -> dict[str, dict[str, frozenset[str]]]:
    """解析部署方按店、类目核准的实物素材。拒绝键冲突、演示插图与任意 URL，缺清单则停用发布。"""
    if not value:
        return {}
    try:
        raw = json.loads(value)
        if not isinstance(raw, dict):
            raise ValueError
        result: dict[str, dict[str, frozenset[str]]] = {}
        used = set(ARTWORK)
        for shop, listing in raw.items():
            if not re.fullmatch(r"[a-z0-9-]{1,40}", shop) or not isinstance(listing, dict):
                raise ValueError
            result[shop] = {}
            for department, keys in listing.items():
                if department not in DEPARTMENT_FIELDS or not isinstance(keys, list):
                    raise ValueError
                for key in keys:
                    if (
                        not isinstance(key, str)
                        or not re.fullmatch(r"[a-z][a-z0-9-]{0,63}", key)
                        or key in used
                    ):
                        raise ValueError
                    used.add(key)
                result[shop][department] = frozenset(keys)
        return result
    except ValueError:
        raise RuntimeError("请核对分店核准素材清单") from None
