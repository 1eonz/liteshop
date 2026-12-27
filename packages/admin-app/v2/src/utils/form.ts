/** 读取原生表单中的文本值。口令和证据原文等有精确格式要求的字段须按业务要求单独读取。 */
export function fieldValue(data: FormData, key: string) {
  return String(data.get(key) ?? '').trim()
}
