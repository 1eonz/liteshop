/** 经营服务与销售凭证用语，站内留痕、离线模拟和真实触达必须区分。 */
import type { CareRecord, DeliveryState, ServiceNotice } from '@liteshop/shared-types'

export const careCopy = {
  title: '销售凭证与服务',
  voucher: '销售凭证',
  voucherHint: '仅供核对原交易和批次，不能代替发票。',
  unavailable: '本单暂无可核实的销售凭证。',
  received: '原单实付',
  paidAt: '付款时间',
  lots: '出库批号',
  manufacturer: '生产企业',
  approval: '批准信息',
  events: '服务通知',
  records: '跟进记录',
  emptyEvents: '暂无服务通知',
  emptyRecords: '暂无跟进记录',
  actor: '操作人',
  batch: '召回批次',
  subscribe: '订阅消息',
  sms: '短信',
  noticeId: '通知编号',
  note: '处理说明',
  result: '跟进结果',
  hint: '请只记录实际处理情况，不填写姓名、联系方式、病历、处方等敏感资料。',
  simulation: '模拟结果只用于本机验证，不能证明顾客已收到通知。',
  unavailablePharmacy: '药师未在岗或原单缺少有效依据，暂不可登记药学服务。',
  confirm: '确认登记',
  retry: '确认重试',
  saved: '已登记，请核对最新记录和渠道状态。',
  invalid: '请填写处理说明并核对本次操作。',
  closed: '该召回已处置',
  retryHint: '只重试失败或待处理的渠道，按顾客当前授权执行。',
  recordHint: '登记已实际提供的药学服务，保存后会生成服务通知。',
  disposedHint: '确认已完成实物处置后再保存。处置后不能追加跟进或重试通知。',
  event: {
    RECALL: '批次召回',
    SHIPMENT: '发货通知',
    REFUND: '退款通知',
    SERVICE: '服务通知',
  } satisfies Record<ServiceNotice['kind'], string>,
  state: {
    DISABLED: '已关闭',
    SIMULATED: '已模拟',
    FAILED: '失败',
    PENDING: '待处理',
  } satisfies Record<DeliveryState, string>,
  kind: { PHARMACY: '登记药学服务', FOLLOW_UP: '登记召回跟进', RETRY: '重试通知' } satisfies Record<
    CareRecord['kind'],
    string
  >,
  outcomes: { UNREACHED: '未触达', CONTACTED: '已联系', DISPOSED: '已处置' } satisfies Record<
    Exclude<CareRecord['outcome'], 'NOT_APPLICABLE'>,
    string
  >,
} as const
