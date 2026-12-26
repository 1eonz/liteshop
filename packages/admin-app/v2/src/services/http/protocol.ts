/** 仅处理传输格式，不解析业务对象，也不把异常原文交给组件。 */
import type { ApiError, Envelope } from '@liteshop/shared-types'
import { common } from '../../i18n/common.ts'

/** 对路径变量逐段编码，防止资源引用改变路由或拼入额外查询参数。 */
export function resolvePath(template: string, values?: Record<string, string>) {
  return template.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = values?.[name]
    if (!value || value === '.' || value === '..') throw new Error(common.invalid)
    return encodeURIComponent(value)
  })
}

/** 只暴露 HTTP 状态和契约公开文案，避免 React Query 保留携带密码或令牌的 Axios 配置。 */
export class RequestError extends Error {
  readonly status: number
  readonly requestId?: string

  /** status 为 0 表示本机未取得可信响应，写入结果可能尚未核实。 */
  constructor(message: string, status = 0, requestId?: string) {
    super(message)
    this.status = status
    this.requestId = requestId
  }
}

/** 仅接受 v2 的标准错误信封，不展示网关 HTML、异常堆栈或原始参数。 */
export function publicError(status: number, body: Partial<ApiError> | null, write: boolean) {
  if (typeof body?.code === 'number' && typeof body.message === 'string'
    && typeof body.i18nKey === 'string' && typeof body.requestId === 'string') {
    return new RequestError(body.message, status, body.requestId)
  }
  return new RequestError(write ? common.unknown : common.offline, status)
}

/** 非标准的成功结果不能被当成已处理的订单或空列表。 */
export function unpack<T>(body: Envelope<T> | null): T {
  if (body?.code !== 0 || body.data === null || body.data === undefined) {
    throw new RequestError(common.invalid)
  }
  return body.data
}
