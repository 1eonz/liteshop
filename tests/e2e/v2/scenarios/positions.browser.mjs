/** 按 Plan 41 岗位表独立核对可见菜单和读请求，防止只在界面隐藏无权操作。 */
import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { logout } from '../operator/actions.mjs'
import { staffSessions } from '../operator/staff.mjs'
import { inspect } from '../support/ui.mjs'

export const title = '七岗逐页核对十个工作区的菜单、查询和退出'

/** 预期值来自经营规则。工作台也预览订单与工单，按岗位核对整个访问过程的请求集合。 */
export async function run(context) {
  const requests = {
    工作台: ['getSummary', 'getSalesReport', 'listAdminOrders', 'listTickets'],
    门店经营: ['getSettings'],
    商品与批次: ['listAdminProducts', 'listAdminCategories'],
    订单与履约: ['listAdminOrders'],
    服务与退款: ['listTickets'],
    库存流水: ['listInventory'],
    运费规则: ['getFreight'],
    资金对账: ['listFunds', 'getStatement'],
    团队与岗位: ['listStaff'],
    操作记录: ['listAudit'],
  }
  const staff = {
    MANAGER: ['工作台', '门店经营', '商品与批次', '订单与履约', '服务与退款', '库存流水', '运费规则', '操作记录'],
    CATALOG: ['商品与批次'],
    REVIEWER: ['商品与批次'],
    WAREHOUSE: ['商品与批次', '订单与履约', '库存流水'],
    SUPPORT: ['订单与履约', '服务与退款'],
    FINANCE: ['订单与履约', '服务与退款', '资金对账'],
  }
  const enter = await staffSessions(context, Object.keys(staff))
  for (const [role, tabs] of Object.entries({ OWNER: Object.keys(requests), ...staff })) {
    await enter(role, async (ui, network) => {
      const { page } = ui
      await expect(page.locator('nav a:visible')).toHaveText(tabs)
      assert.deepEqual(network.calls.slice(0, 2), ['adminLogin', 'getAccess'])
      for (const tab of tabs) {
        await ui.nav(tab)
        await expect(page.locator('main h1')).toHaveText(tab)
        for (const name of requests[tab]) await expect.poll(() => network.count(name)).toBeGreaterThan(0)
        await page.waitForLoadState('networkidle')
        await inspect(page)
        // 只有店主包含全部十页。额外检查每页窄屏，同时保留其他岗位的独立桌面检查。
        if (role === 'OWNER') {
          await page.setViewportSize({ width: 360, height: 820 })
          await inspect(page)
          await page.setViewportSize({ width: 1344, height: 832 })
        }
      }
      await logout(ui)
      await expect.poll(() => network.count('logout')).toBe(1)
      const allowed = ['adminLogin', 'getAccess', 'logout', ...tabs.flatMap(tab => requests[tab])]
      assert.deepEqual(new Set(network.calls), new Set(allowed))
    })
  }
}
