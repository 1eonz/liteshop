/** 统一处理整数分价签与服务端带时区的时间。展示不参与后台金额核算。 */

/** 以整数分拆出元和两位小数，防止除法造成视觉舍入差异。 */
export function formatPrice(cents: number) {
  if (!Number.isSafeInteger(cents) || cents < 0) throw new RangeError('金额必须是非负整数分');
  return '¥' + Math.floor(cents / 100) + '.' + String(cents % 100).padStart(2, '0');
}

/** 转换为本机日期及 24 小时时分，不依赖微信基础库是否提供 Intl。 */
export function localTime(iso: string) {
  const date = new Date(iso);
  // 月、日和时分统一补两位，列表切换记录时数字位置不跳动。
  const pad = (value: number) => String(value).padStart(2, '0');
  return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-')
    + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes());
}
