/** 契约状态与界面短语一一对应，新增枚举时类型检查会提示缺失的译文。 */
import type {
  AdminOrderResponse, Department, OrderStatus, PaymentMode, PaymentStatus, StaffRole, TicketKind, TicketStatus,
} from '@liteshop/shared-types'

export const roleName = {
  OWNER: '店主', MANAGER: '店长', CATALOG: '商品', REVIEWER: '复核', WAREHOUSE: '仓配',
  SUPPORT: '客服', FINANCE: '财务',
} satisfies Record<StaffRole, string>

export const departmentName = {
  DAILY: '日用好物', PRIVATE: '成人用品', OTC: '非处方药',
} satisfies Record<Department, string>

export const orderName = {
  PENDING_PAYMENT: '待付款', PAID: '已付款', SHIPPED: '已发货', COMPLETED: '已完成', CANCELLED: '已取消',
} satisfies Record<OrderStatus, string>

export const paymentName = {
  UNPAID: '未支付', PENDING: '支付待核实', SUCCESS: '支付成功',
  CLOSED: '已关闭', REFUNDING: '退款中', REFUNDED: '已退款',
} satisfies Record<PaymentStatus, string>

export const shippingName = {
  NOT_REQUIRED: '无需同步', PENDING: '待核对', SYNCED: '已同步', FAILED: '同步失败',
} satisfies Record<AdminOrderResponse['shippingSync'], string>

export const kindName = {
  SERVICE: '售后咨询', QUALITY: '质量投诉', REFUND: '整单退款',
} satisfies Record<TicketKind, string>

export const ticketName = {
  OPEN: '待处理', RESOLVED: '已处理', REJECTED: '已拒绝',
} satisfies Record<TicketStatus, string>

export const modeName = {
  LOCAL: '本机模拟支付', WECHAT: '微信支付', DISABLED: '支付已停用',
} satisfies Record<PaymentMode, string>
