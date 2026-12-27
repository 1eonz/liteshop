"""本店运营账号和经营公示入口。权限均由 Admin 依赖根据服务端操作名核实。"""

from fastapi import APIRouter

from qihe.api.dependencies import Admin, Identifier, Page
from qihe.schemas.common import PageResponse, ResultResponse, Success
from qihe.schemas.staff import (
    AccessResponse,
    PasswordUpdate,
    StaffCreate,
    StaffResponse,
    StaffUpdate,
    StoreProfileResponse,
    StoreProfileUpdate,
)
from qihe.services import shops, staff

router = APIRouter(prefix="/admin")


@router.get("/access", operation_id="getAccess")
async def current_access(work: Admin) -> Success[AccessResponse]:
    """识别当前店铺、岗位和可用工作区。"""
    return work.success(staff.access(work))


@router.get("/staff", operation_id="listStaff")
async def members(work: Admin, page: Page) -> Success[PageResponse[StaffResponse]]:
    """店主分页查看本店人员。"""
    return work.success(await staff.members(work, page))


@router.post("/staff", operation_id="createStaff")
async def create_staff(work: Admin, body: StaffCreate) -> Success[StaffResponse]:
    """创建非店主岗位。"""
    return work.success(await staff.create(work, body))


@router.put("/staff/{staffId}", operation_id="updateStaff")
async def update_staff(
    work: Admin, staffId: Identifier, body: StaffUpdate
) -> Success[StaffResponse]:
    """调整岗位、启停或重置员工登录。"""
    return work.success(await staff.update(work, staffId, body))


@router.put("/password", operation_id="changePassword")
async def change_password(work: Admin, body: PasswordUpdate) -> Success[ResultResponse]:
    """本人改密后强制重新登录。"""
    return work.success(await staff.password(work, body))


@router.get("/profile", operation_id="getStoreProfile")
async def store_profile(work: Admin) -> Success[StoreProfileResponse]:
    """读取本店核验资料。"""
    return work.success(shops.profile(work))


@router.put("/profile", operation_id="updateStoreProfile")
async def change_profile(work: Admin, body: StoreProfileUpdate) -> Success[StoreProfileResponse]:
    """改动分项依据，更新门店共享版本号。"""
    return work.success(await shops.change_profile(work, body))
