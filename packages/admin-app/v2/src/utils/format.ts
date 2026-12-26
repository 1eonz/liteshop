/** 统一人民币与营业时间格式。仅展示时换算，提交请求始终沿用整数分。 */
const amount = new Intl.NumberFormat('zh-CN', {
  minimumFractionDigits: 2, maximumFractionDigits: 2,
})

const dateTime = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

/** 把人民币分转为带千分位的元，保留零金额的两位小数。 */
export function formatPrice(cents: number) {
  return '¥' + amount.format(cents / 100)
}

/** 把带时区的 API 时间转为中国标准时间，日期型的批次效期不走本函数。 */
export function formatTime(iso: string) {
  return dateTime.format(new Date(iso))
}
