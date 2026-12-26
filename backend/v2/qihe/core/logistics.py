"""物流公司和运单比对规则。出库前的分组唯一性和发货后的微信核对使用同一套映射。"""

# 按小程序物流接口认可的编码处理名称和简称。未知公司保留录入值，不推测归属。
CARRIERS = {
    "顺丰速运": "SF",
    "顺丰快递": "SF",
    "顺丰": "SF",
    "中通快递": "ZTO",
    "中通": "ZTO",
    "圆通速递": "YTO",
    "圆通快递": "YTO",
    "圆通": "YTO",
    "申通快递": "STO",
    "申通": "STO",
    "韵达快递": "YD",
    "韵达": "YD",
    "京东物流": "JD",
    "京东快递": "JD",
    "京东": "JD",
    "极兔速递": "JTSD",
    "极兔快递": "JTSD",
    "极兔": "JTSD",
    "邮政特快专递": "EMS",
    "中国邮政EMS": "EMS",
}


def compact(text: str) -> str:
    """清除扫描枪、复制粘贴可能附带的空格、制表符和换行，保留数字前导零。"""
    return "".join(text.split())


def carrier_code(carrier: str) -> str:
    """统一编码大小写并合并已知别名，确保同一公司不会重复登记。"""
    name = compact(carrier).upper()
    return CARRIERS.get(name, name)


def package_key(carrier: str, tracking_no: str) -> tuple[str, str]:
    """仅比较时统一运单大小写，物流查询仍使用清理空白后的原始单号。"""
    return carrier_code(carrier), compact(tracking_no).upper()
