"""目录展示、交易复核和运营统计共用的资料清单，列名只来自本地代码。"""

# 图片必须是移动端随包发布的素材键。额外资料按类目叠加，未知类目一律不发布。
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
