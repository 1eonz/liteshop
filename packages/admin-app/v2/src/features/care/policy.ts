/** 经营服务表单的本地守卫。通知、凭证和记录必须来自同一原单，最终授权由服务器核验。 */
import type {
  AdminSettingsResponse,
  CareCreate,
  OrderCareResponse,
  ServiceNotice,
} from '@liteshop/shared-types'
import { common } from '../../i18n/common.ts'
import { RequestError } from '../../services/http/protocol.ts'

/** 原单及通知编号不一致时整份拒收，不能靠过滤部分字段保留其他订单的内容。 */
export function checkedCare(value: OrderCareResponse, orderId: string, orderNo: string) {
  if (
    value.orderId !== orderId ||
    (value.voucher && value.voucher.orderNo !== orderNo) ||
    value.notices.some((notice) => notice.orderId !== orderId)
  ) {
    throw new RequestError(common.invalid)
  }
  return value
}

/** 仅有经营权限且原单含药品时查询配置。已过期、主动停业或药师离岗均不可登记。 */
export function pharmacyAvailable(
  settings: Pick<
    AdminSettingsResponse,
    'otcAllowed' | 'otcEnabled' | 'pharmacistOnDuty' | 'otcUntil'
  >,
  now = Date.now(),
) {
  return (
    settings.otcAllowed &&
    settings.otcEnabled &&
    settings.pharmacistOnDuty &&
    (!settings.otcUntil || Date.parse(settings.otcUntil) > now)
  )
}

/** 重试只处理失败或未决的渠道。已关闭与已模拟不能作为重试依据。 */
export function retryAllowed(notice: ServiceNotice) {
  return [notice.subscriptionState, notice.smsState].some(
    (status) => status === 'FAILED' || status === 'PENDING',
  )
}

/** 重新核对目标通知和处置状态，按动作白名单组装请求，药学登记不能带通知号。 */
export function careDraft(
  draft: CareCreate,
  detail: OrderCareResponse,
  pharmacy: boolean,
): CareCreate | undefined {
  const { kind, noticeId, outcome } = draft
  const note = draft.note.trim()
  if (!note || note.length > 300) return
  if (kind === 'PHARMACY') {
    if (pharmacy && detail.voucher) return { kind, note }
    return
  }
  const notice = detail.notices.find(
    (item) => item.id === noticeId && item.orderId === detail.orderId,
  )
  if (
    !notice ||
    detail.records.some((row) => row.noticeId === noticeId && row.outcome === 'DISPOSED')
  )
    return
  if (kind === 'RETRY' && retryAllowed(notice)) return { kind, note, noticeId }
  if (kind === 'FOLLOW_UP' && notice.kind === 'RECALL' && outcome)
    return { kind, note, noticeId, outcome }
}
