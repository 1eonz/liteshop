/** 营业日、资质时刻及日账统一使用东八区，避免按操作者电脑时区改变核准截止日。 */
const BUSINESS_OFFSET_MS = 8 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

/** 返回营业日及偏移后的 YYYY-MM-DD。 */
export function businessDate(days = 0, now = Date.now()) {
  return new Date(now + BUSINESS_OFFSET_MS + days * DAY_MS).toISOString().slice(0, 10)
}

/** 转换为原生日期时间控件的本地格式，精确至秒，空值保持未填写。 */
export function businessInput(iso?: string | null) {
  return iso ? new Date(Date.parse(iso) + BUSINESS_OFFSET_MS).toISOString().slice(0, 19) : ''
}

/** 同一时刻沿用原始时间精度；更改后明确传入东八区偏移。 */
export function businessInstant(value: string, previous?: string | null) {
  // 原生控件会省略为零的秒，核对前统一补齐。
  const seconds = value.length === 16 ? value + ':00' : value
  if (previous && seconds === businessInput(previous)) return previous
  return value + '+08:00'
}
