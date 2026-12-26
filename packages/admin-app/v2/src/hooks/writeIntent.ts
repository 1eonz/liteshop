/** 仅内存维护正在提交或结果未知的意图，避免在 URL、持久缓存和日志中暴露业务正文。 */
import { RequestError } from '../services/http/protocol.ts'

/** 比对的是服务层已经组装好的有序字段，同一表单重试必须复用原请求标识。 */
export interface WriteIntent {
  id: string
  fingerprint: string
}

/** 上次未得到明确结果且内容一致时沿用意图，修改目标或参数立即换号。 */
export function nextIntent(previous: WriteIntent | undefined, input: unknown): WriteIntent {
  const fingerprint = JSON.stringify(input)
  if (previous?.fingerprint === fingerprint) return previous
  return { id: crypto.randomUUID(), fingerprint }
}

/** 校验失败或冲突已明确拒绝写入，只有网络、限流、超时及服务异常需要留号。 */
export function outcomeUnknown(error: unknown) {
  if (!(error instanceof RequestError)) return true
  return !error.status || error.status === 408 || error.status === 429 || error.status >= 500
}
