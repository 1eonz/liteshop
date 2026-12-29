/** 手机商家端仅切换布局与导航顺序，不能根据路径或角色猜测权限。 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { isMobileEntry, mobileAreas } from '../src/routes/mobile.ts'

/** 手机深链和重复刷新仍在同一入口，普通桌面地址及同名前缀保持原样。 */
test('手机入口按完整首段识别，不误判桌面查询或相近路径', () => {
  for (const hash of ['#/mobile', '#/mobile/', '#/mobile/orders?status=PAID']) assert.ok(isMobileEntry(hash))
  for (const hash of ['', '#/', '#/products', '#/mobile-test', '#/orders?from=mobile']) assert.ok(!isMobileEntry(hash))
})

/** 手机底栏只能来自已授权集合。只有财务入口的用户也有可点击的首项，无权限时保持空。 */
test('常用入口依岗位过滤，专岗和无权限不会回退到未授权工作台', () => {
  const available = ['audit', 'orders', 'tickets', 'settings', 'products', 'overview'].map(key => ({ key }))
  assert.deepEqual(mobileAreas(available).map(item => item.key), ['overview', 'products', 'orders', 'tickets'])
  assert.deepEqual(mobileAreas([{ key: 'funds' }]), [{ key: 'funds' }])
  assert.deepEqual(mobileAreas([]), [])
})
