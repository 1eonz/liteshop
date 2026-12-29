"""会员与营销入口。运营人员管理活动，买家只操作自己的选择。"""

from fastapi import APIRouter

from qihe.api.dependencies import Admin, Buyer, Identifier, Page
from qihe.schemas.common import PageResponse, Success
from qihe.schemas.marketing import (
    CampaignCreate,
    CampaignResponse,
    CampaignUpdate,
    MembershipResponse,
    MembershipUpdate,
)
from qihe.services import marketing

router = APIRouter()


@router.get("/admin/campaigns", operation_id="listCampaigns")
async def campaigns(work: Admin, page: Page) -> Success[PageResponse[CampaignResponse]]:
    """核实本店发行与核销情况。"""
    return work.success(await marketing.list_campaigns(work, page))


@router.post("/admin/campaigns", operation_id="createCampaign")
async def create_campaign(work: Admin, body: CampaignCreate) -> Success[CampaignResponse]:
    """创建日用品活动。"""
    return work.success(await marketing.create(work, body))


@router.put("/admin/campaigns/{campaignId}", operation_id="updateCampaign")
async def update_campaign(
    work: Admin, campaignId: Identifier, body: CampaignUpdate
) -> Success[CampaignResponse]:
    """按当前修订号启停活动。"""
    return work.success(await marketing.update(work, campaignId, body))


@router.get("/membership", operation_id="getMembership")
async def member(work: Buyer) -> Success[MembershipResponse]:
    """读取本店个人权益。"""
    return work.success(await marketing.membership(work))


@router.put("/membership", operation_id="updateMembership")
async def choose_membership(work: Buyer, body: MembershipUpdate) -> Success[MembershipResponse]:
    """本人选择加入、退出或领取指定优惠券。"""
    return work.success(await marketing.choose(work, body))
