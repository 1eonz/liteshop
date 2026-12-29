"""活动、会员和券的输入输出，时间必须带时区。"""

from typing import Literal, Self

from pydantic import AwareDatetime, Field, StrictBool, field_validator, model_validator

from qihe.schemas.common import Cents, Input, Output, Reference, Revision

type CampaignKind = Literal["FIXED", "PERCENT", "FULL_REDUCTION"]
type OfferStatus = Literal["AVAILABLE", "CLAIMED", "RESERVED", "USED", "ENDED"]


class CampaignCreate(Input):
    """折扣为买家应付比例万分数，固定减免与门槛以分表示。"""

    name: str = Field(min_length=1, max_length=40)
    kind: CampaignKind
    threshold_cents: Cents
    value: int = Field(strict=True, ge=1, le=2147483647)
    limit: int = Field(strict=True, ge=1, le=1000000)
    starts_at: AwareDatetime
    ends_at: AwareDatetime

    @field_validator("starts_at", "ends_at", mode="before")
    @classmethod
    def explicit_time(cls, value: object) -> str:
        """接口仅接受绝对时间，避免数字时间戳的单位歧义。"""
        if not isinstance(value, str) or "T" not in value:
            raise ValueError("时间须为带时区的 ISO 日期时间")
        return value

    @model_validator(mode="after")
    def rules(self) -> Self:
        """活动开始早于截止，折扣不能超过原价，满减须有门槛。"""
        if self.ends_at <= self.starts_at or (self.kind == "PERCENT" and self.value >= 10000):
            raise ValueError("活动时段或折扣无效")
        if self.kind == "FULL_REDUCTION" and self.threshold_cents <= self.value:
            raise ValueError("满减门槛须大于减免金额")
        return self


class CampaignUpdate(Input):
    """仅允许在原修订号基础上切换发布状态。"""

    revision: Revision
    active: StrictBool


class OfferTerms(Output):
    """会员和运营视图共用的活动条款，不包含买家身份。"""

    id: Reference
    name: str
    kind: CampaignKind
    threshold_cents: Cents
    value: int
    starts_at: AwareDatetime
    ends_at: AwareDatetime


class CampaignResponse(OfferTerms):
    """管理端读取总领取、当前占用和已使用数量。"""

    revision: Revision
    active: bool
    limit: int
    claimed: int
    reserved: int
    used: int


class MemberOffer(OfferTerms):
    """当前买家本次查看时的活动状态。"""

    status: OfferStatus


class MembershipResponse(Output):
    """未加入时不显示积分，不提供可识别其他买家的信息。"""

    joined: bool
    points: int
    offers: list[MemberOffer]


class MembershipUpdate(Input):
    """领取优惠券需指定活动，加入与退出禁止指定活动。"""

    action: Literal["JOIN", "LEAVE", "CLAIM"]
    campaign_id: Reference = ""

    @model_validator(mode="after")
    def action_fields(self) -> Self:
        """防止把加入会员与领取具体优惠捆绑为同一次操作。"""
        if bool(self.campaign_id) != (self.action == "CLAIM"):
            raise ValueError("请核对活动编号")
        return self
