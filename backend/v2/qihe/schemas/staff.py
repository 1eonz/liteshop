"""店主、员工与经营档案接口。写入口令只用于验证和生成口令摘要。"""

from typing import Annotated, Literal

from pydantic import AfterValidator, AwareDatetime, Field, StrictBool

from qihe.schemas.common import Input, Output, Reference, Revision

# 常规员工管理不能创设第二个店主，店主只能在开店时建立。
type Employee = Literal["MANAGER", "CATALOG", "REVIEWER", "WAREHOUSE", "SUPPORT", "FINANCE"]
type StaffRole = Literal[
    "OWNER", "MANAGER", "CATALOG", "REVIEWER", "WAREHOUSE", "SUPPORT", "FINANCE"
]
type Permission = Literal[
    "SUMMARY",
    "SETTINGS",
    "PROFILE",
    "TEAM",
    "CATALOG",
    "EDIT",
    "PUBLISH",
    "INVENTORY",
    "ORDERS",
    "SHIP",
    "SERVICE",
    "REFUND",
    "AUDIT",
    "FREIGHT",
    "RECONCILE",
    "ADJUST",
    "RETURNS",
]
type Username = Annotated[
    str, Field(min_length=3, max_length=40, pattern="^[a-z][a-z0-9_-]{2,39}$")
]


def validate_password(value: str) -> str:
    """口令按 UTF-8 实际字节数核实上限，保留空格，不做可能改变登录依据的隐式截断。"""
    if not value.strip() or "\0" in value or len(value.encode()) > 72:
        raise ValueError("口令未满足要求")
    return value


type Password = Annotated[
    str,
    Field(
        min_length=12, max_length=72, json_schema_extra={"format": "password", "writeOnly": True}
    ),
    AfterValidator(validate_password),
]


class AccessResponse(Output):
    """登录后本店岗位与菜单权限，后续每次操作仍要重新鉴权。"""

    shop: Reference
    shop_name: str
    username: Reference
    position: StaffRole
    permissions: list[Permission]


class StaffCreate(Input):
    """店主创建员工时指定唯一账号和岗位。"""

    username: Username
    password: Password = Field(repr=False)
    position: Employee


class StaffUpdate(Input):
    """设置岗位和启停状态，密码只在重置时传，不接受显式空口令。"""

    revision: Revision
    position: Employee
    active: StrictBool
    password: Password = Field(default="", repr=False)


class StaffResponse(Output):
    """运营人员基本资料，不返回口令或登录凭据。"""

    id: Reference
    username: Reference
    position: StaffRole
    active: bool
    revision: Revision


class PasswordUpdate(Input):
    """本人改密必须同时校验原口令。"""

    current_password: str = Field(
        min_length=1,
        max_length=128,
        repr=False,
        json_schema_extra={"format": "password", "writeOnly": True},
    )
    new_password: Password = Field(repr=False)


class StoreProfileUpdate(Input):
    """店主维护公示与分项许可，日期均需明确时区；不接收凭据原件。"""

    revision: Revision
    name: str = Field(min_length=1, max_length=80)
    customer_phone: str = Field(min_length=5, max_length=32)
    qualification: str = Field(min_length=1, max_length=500)
    pharmacy_notice: str = Field(max_length=500)
    private_allowed: StrictBool
    otc_allowed: StrictBool
    licensed_until: AwareDatetime
    private_until: AwareDatetime | None
    otc_until: AwareDatetime | None
    evidence: str = Field(min_length=1, max_length=120)


class StoreProfileResponse(StoreProfileUpdate, Output):
    """授权资料仅本店店主可查；店号和演示标记不能从这里修改。"""

    code: Reference
    demonstration: bool
    # 新店尚未登记时按原始状态返回空串，输入模型仍要求真实资料。
    customer_phone: str = Field(max_length=32)
    qualification: str = Field(max_length=500)
    evidence: str = Field(max_length=120)
