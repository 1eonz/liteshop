/** 我的页面只显示中性服务事件。渠道状态表示事件发生时的尝试结果，不能推断当前授权或实际送达。 */
export const notificationWords = {
  title: '服务通知',
  close: '收起服务通知',
  skip: '暂不订阅',
  purpose:
    '可接收发货、退款、召回和售后进度提醒。两项默认关闭，可单独撤销。拒绝不影响购物和查看站内记录。',
  simulation: '本地模拟，不会发送微信消息或短信。',
  unavailable: '暂未开通微信消息和短信发送，可查看站内记录。',
  subscribe: '开启订阅消息',
  withdraw: '撤销订阅消息',
  sms: '开启短信通知',
  stopSms: '撤销短信通知',
  records: '站内记录',
  empty: '暂无服务通知',
  view: '查看原单',
  kind: { SHIPMENT: '发货提醒', REFUND: '退款进度', RECALL: '召回提醒', SERVICE: '服务进度' },
  state: { DISABLED: '已关闭', SIMULATED: '已模拟', FAILED: '失败', PENDING: '待处理' },
  // 授权结果以服务端本次修订为准，提交前不显示“已开启”。
  channels: (subscribe: boolean, sms: boolean) =>
    '订阅消息' + (subscribe ? '已开启' : '已关闭') + ' · 短信' + (sms ? '已开启' : '已关闭'),
  // 同一站内事件的两个渠道各自记录，某一渠道失败不影响另一渠道和原订单。
  delivery: (subscriptionState: string, smsState: string) =>
    '订阅消息 · ' + subscriptionState + '　短信 · ' + smsState,
} as const;
