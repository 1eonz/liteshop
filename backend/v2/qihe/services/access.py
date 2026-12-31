"""按服务端操作名逐项授权。后台导航和按钮只消费授权结果，不能替代这里的检查。"""

from qihe.core.errors import forbidden
from qihe.repositories.identity import Account
from qihe.schemas.staff import Permission

# 显式列出可执行动作。未映射的后台新路由在所有岗位（包括店主）都不可用。
ACTIONS: dict[Permission, tuple[str, ...]] = {
    "PROFILE": ("getStoreProfile", "updateStoreProfile"),
    "TEAM": ("listStaff", "createStaff", "updateStaff"),
    "SUMMARY": ("getSummary", "getSalesReport"),
    # 装修权随本店日常设置权，共用店主、店长授权，商品岗位不能直接修改首页。
    "SETTINGS": (
        "getSettings",
        "updateSettings",
        "getStorePages",
        "updateStorePages",
        "createStorePreview",
        "getPreviewWechatCode",
        "revokeStorePreview",
        "listCampaigns",
        "createCampaign",
        "updateCampaign",
    ),
    "CATALOG": ("listAdminProducts", "listAdminCategories"),
    "EDIT": (
        "createCategory",
        "updateCategory",
        "createProduct",
        "updateProductDraft",
        "archiveProduct",
        "listArtworks",
        "uploadArtwork",
        "archiveArtwork",
    ),
    "PUBLISH": ("updateProduct",),
    # 供应商档案、采购价格和审批性质的写入另由服务层核对管理权。
    "INVENTORY": (
        "addBatch",
        "recallBatch",
        "listInventory",
        "getSupply",
        "updateSupply",
        "createPurchase",
        "listPurchases",
        "updatePurchase",
        "listStockMoves",
        "createStockMove",
    ),
    "ORDERS": ("listAdminOrders", "getAdminOrder"),
    "SHIP": ("shipOrder", "checkShipping"),
    "SERVICE": ("listTickets", "replyTicket", "getOrderCare", "recordOrderCare"),
    "REFUND": (),  # 资金动作须在工单受理权限之外单独检查。
    "AUDIT": ("listAudit",),
    "FREIGHT": ("getFreight", "updateFreight"),
    "ADJUST": ("changeOrder",),
    "RETURNS": ("inspectReturn",),
    "RECONCILE": (
        "listFunds",
        "compareStatement",
        "getStatement",
        "getProfitReport",
        "updateOrderCosts",
    ),
}
REQUIRED = {operation: right for right, operations in ACTIONS.items() for operation in operations}
SELF_SERVICE = {"getAccess", "changePassword"}
GRANTS: dict[str, tuple[Permission, ...]] = {
    "OWNER": tuple(ACTIONS),
    "MANAGER": (
        "SUMMARY",
        "SETTINGS",
        "CATALOG",
        "EDIT",
        "PUBLISH",
        "INVENTORY",
        "ORDERS",
        "SHIP",
        "SERVICE",
        "AUDIT",
        "FREIGHT",
        "ADJUST",
        "RETURNS",
    ),
    "CATALOG": ("CATALOG", "EDIT"),
    "REVIEWER": ("CATALOG", "PUBLISH"),
    "WAREHOUSE": ("CATALOG", "INVENTORY", "ORDERS", "SHIP", "RETURNS"),
    "SUPPORT": ("ORDERS", "SERVICE"),
    "FINANCE": ("ORDERS", "SERVICE", "REFUND", "RECONCILE"),
}


def permissions(account: Account | None) -> tuple[Permission, ...]:
    """只信任本次数据库所属账号；缺失岗位和未知角色一律不给权限。"""
    if account is None or not account.active or account.role != "ADMIN":
        return ()
    return GRANTS.get(account.position or "", ())


def require(account: Account | None, operation: str) -> None:
    """拒绝从非本店运营身份或未声明的后台动作进入，资金动作在工单服务内二次授权。"""
    grants = permissions(account)
    if not grants:
        raise forbidden()
    if operation in SELF_SERVICE:
        return
    right = REQUIRED.get(operation)
    if right is None or right not in grants:
        raise forbidden()
