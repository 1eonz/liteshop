"""前台公示、专区声明、两类登录与店铺开关的契约边界。"""

from typing import Literal

from pydantic import AwareDatetime, Field, StrictBool, field_validator

from qihe.schemas.common import Input, Nonempty, Output, PaymentMode, Reference, Revision, Role
from qihe.schemas.store_pages import StoreHome


class StoreSettings(Input):
    """日常运营可改的三个开关，revision 是修改前看到的版本。"""

    private_enabled: StrictBool
    otc_enabled: StrictBool
    pharmacist_on_duty: StrictBool
    revision: Revision


class ShopResponse(Output):
    """只公开裁剪后的经营能力、咨询方式和生效首页。"""

    code: Reference
    name: str
    private_enabled: bool
    otc_enabled: bool
    pharmacist_on_duty: bool
    customer_phone: str
    pharmacy_notice: str
    qualification: str
    payment_mode: PaymentMode
    private_until: AwareDatetime | None
    otc_until: AwareDatetime | None
    revision: Revision
    # 可选的已发布装修。未发布、已撤回或配置不兼容时沿用随包首页。
    home: StoreHome | None = None


class AdminSettingsResponse(ShopResponse):
    """管理员额外可见核准上限，但不可通过业务接口扩大。"""

    private_allowed: bool
    otc_allowed: bool


class AgeConfirmationCreate(Input):
    """必须主动肯定成年声明，禁止布尔类型以外的等价数值。"""

    # 在保留严格布尔校验的同时，向结构文档明确只有 true 是有效声明。
    confirmed: StrictBool = Field(json_schema_extra={"enum": [True]})

    @field_validator("confirmed")
    @classmethod
    def must_confirm(cls, value: bool) -> bool:
        """未确认时不签发专区凭证。"""
        if not value:
            raise ValueError("尚未确认")
        return value


class AgePassResponse(Output):
    """短时有效，不能充当登录或法定年龄凭证。"""

    age_pass: Nonempty
    expires_at: AwareDatetime


class SessionCreate(Input):
    """微信一次性 code 或本机设备随机标识，不接收手机号。"""

    mode: Literal["WECHAT", "LOCAL"]
    code: Nonempty = Field(max_length=256)


class AdminSessionCreate(Input):
    """密码原样校验，禁止在异常和日志里回显。"""

    username: Reference
    password: Nonempty = Field(max_length=128, repr=False)


class SessionResponse(Output):
    """业务会话不包含微信凭据。"""

    access_token: Nonempty = Field(repr=False)
    expires_at: AwareDatetime
    role: Role
