/** 校验契约入口、公开错误、内存身份、分页与金额的基础约束。 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { common } from '../src/i18n/common.ts'
import { publicError, resolvePath, unpack } from '../src/services/http/protocol.ts'
import { readPageSize, safeFilter, savePageSize } from '../src/hooks/paging.ts'
import { formatPrice, formatTime } from '../src/utils/format.ts'
import { useSession } from '../src/features/session/state.ts'
import type { Operator } from '../src/features/session/state.ts'

/** 资源引用不得改变路径结构；缺失数据不能被组件误判为成功。 */
test('路径按段编码，失败信封禁止回显敏感参数', () => {
  assert.equal(resolvePath('/orders/{id}', { id: 'x/y?z' }), '/orders/x%2Fy%3Fz')
  assert.throws(() => resolvePath('/orders/{id}', { id: '..' }))
  assert.throws(() => resolvePath('/orders/{id}'))
  assert.throws(() => unpack(null))
  assert.equal(unpack({ data: 0, code: 0, message: '', requestId: 'local' }), 0)
  assert.equal(publicError(500, { message: '不得展示' }, true).message, common.unknown)
  assert.equal(publicError(0, null, false).message, common.offline)
  assert.equal(publicError(409, {
    code: 40901, message: '需重新核实', i18nKey: 'errors.state_changed', requestId: 'r',
  }, true).message, '需重新核实')
})

/** 迟到的旧店响应不能切断已完成登录的新门店。 */
test('注销中止旧身份请求，并隔离后到的旧店失效通知', () => {
  const original: Operator = {
    shop: 'qihe', username: '', controller: new AbortController(),
    session: { accessToken: '', expiresAt: '', role: 'ADMIN' },
  }
  const second: Operator = { ...original, shop: 'songyu', controller: new AbortController() }
  const { enter, leave } = useSession.getState()
  enter(original)
  leave(original, 'switched', 'old')
  assert.equal(original.controller.signal.aborted, true)
  assert.equal(useSession.getState().shop, '')
  enter(second)
  leave(original, 'expired')
  assert.equal(useSession.getState().operator, second)
  assert.equal(useSession.getState().signOutId, null)
  assert.equal(second.controller.signal.aborted, false)
  leave(second, 'signedOut')
  assert.equal(useSession.getState().operator, null)
})

/** 没有浏览器存储权限时仍能使用默认值，查询枚举拒绝未知文本。 */
test('分页偏好在无浏览器权限时安全退回默认值', () => {
  assert.equal(readPageSize(), 10)
  assert.doesNotThrow(() => savePageSize(20))
  assert.doesNotThrow(() => savePageSize(7))
  assert.equal(safeFilter('OPEN', { OPEN: '待处理' }), 'OPEN')
  assert.equal(safeFilter('__proto__', { OPEN: '待处理' }), undefined)
})

/** 元单位保留两位小数，跨日时间统一转换为中国标准时间。 */
test('整数分展示与营业时间', () => {
  assert.equal(formatPrice(0), '¥0.00')
  assert.equal(formatPrice(123456), '¥1,234.56')
  assert.match(formatTime('2026-12-31T16:10:00Z'), /2027.01.01 00:10/)
})
