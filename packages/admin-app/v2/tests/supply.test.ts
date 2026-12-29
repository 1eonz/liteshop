/** 本店分仓操作使用业务确认时的实物量。盘点为绝对数，不与调拨数量混用。 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { moveAction } from '../src/pages/ledger/supply/model.ts'

/** 盘点允许零件，且即使表单有目标仓残值也不带入实际请求。 */
test('分仓盘点保留零件和实物基准，调拨才需要目标仓', () => {
  const source = { warehouseId: 'MAIN', physical: 18, locked: 0 }
  const form = new FormData()
  form.set('quantity', '0')
  form.set('reason', ' 在库复核 ')
  form.set('targetId', 'reserve')
  const count = moveAction('lot', source, 'COUNT', form)
  assert.deepEqual(count, { batchId: 'lot', warehouseId: 'MAIN', expected: 18, action: 'COUNT', quantity: 0, reason: '在库复核' })
  form.set('quantity', '4')
  assert.deepEqual(moveAction('lot', source, 'TRANSFER', form), { ...count, quantity: 4, action: 'TRANSFER', targetId: 'reserve' })
})
