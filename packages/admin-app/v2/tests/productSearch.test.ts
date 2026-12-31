/** 商品工作台和仓配选品复用搜索决策。覆盖慢响应、重复提交和从末页切换条件。 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { PRODUCT_KEYWORD_LIMIT, productSearchIntent } from '../src/features/products/search.ts'

test('相同条件尚在请求时合并重复提交，返回后可再次显式刷新', () => {
  // 两端按去空白后的查询词判断。只改变空白不应把同一读取取消再发。
  assert.deepEqual(productSearchIntent('  洁面巾  ', '洁面巾', 1, true), { action: 'wait', keyword: '洁面巾' })
  assert.equal(productSearchIntent('洁面巾', '洁面巾', 1, false).action, 'refresh')
})

test('切换关键词或从其他页重新搜索时无需等待，删除关键词回到全部', () => {
  assert.deepEqual(productSearchIntent('净手液', '洁面巾', 1, true), { action: 'apply', keyword: '净手液' })
  assert.equal(productSearchIntent('净手液', '净手液', 2, true).action, 'apply')
  assert.deepEqual(productSearchIntent('  ', '净手液', 2, false), { action: 'apply', keyword: '' })
  // 工作台与采购框统一受 listAdminProducts 的查询参数上限约束。
  assert.equal(PRODUCT_KEYWORD_LIMIT, 64)
})
