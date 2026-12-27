/** 单独使用无订单的本店导入日账上限，核对客户端拦截、分页面对大量长编号时的可读性与跨店隔离。 */
import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { login } from '../operator/actions.mjs'
import { staffSessions } from '../operator/staff.mjs'
import { inspect } from '../support/ui.mjs'

export const title = '财务导入 5000 行整日账单，拦截重复及超限数据，另一店不见差异'

/** 商户单号、渠道流水、整数分均取契约上限。只在内存构造文件，不能落盘保存账单或请求明细。 */
async function submitFullDay(ui, network) {
  await ui.nav('资金对账')
  await ui.see('当日暂无核实流水')
  await ui.click('导入标准行')
  const dialog = ui.dialog()
  const csv = Array.from({ length: 5000 }, (_, index) => [
    'CHARGE', 'R' + String(index).padStart(63, '0'), 'C' + String(index).padStart(95, '0'), 2147483647,
  ].join(',')).join('\n')
  const file = dialog.locator('input[type=file]')
  const upload = text => file.setInputFiles({ name: 'local.csv', mimeType: 'text/csv', buffer: Buffer.from(text, 'utf8') })
  await dialog.locator('textarea').fill('CHARGE,abc,id1,12\nCHARGE,abc,id1,12')
  await expect(dialog).toContainText('同方向存在重复商户单号或渠道流水。')
  await expect(ui.button('确认整日核对')).toBeDisabled()
  await upload(csv + '\nCHARGE,extra,extra,1')
  await expect(dialog).toContainText('超过 5,000 行或文件超过 2 MiB')
  await expect(ui.button('确认整日核对')).toBeDisabled()
  assert.equal(network.count('compareStatement'), 0)
  await upload(csv)
  await dialog.getByRole('checkbox').check()
  await inspect(ui.page)
  await ui.click('确认整日核对')
  await ui.see('差异笔数 5000')
  await ui.see('本店笔数 0')
  assert.equal(network.count('compareStatement'), 1)
}

/** 在桌面和窄屏核对差异页，再到另一店查看同日账单，导入绝不能直接生成收款或退款。 */
export async function run(context) {
  const enter = await staffSessions(context, ['FINANCE'])
  let day
  await enter('FINANCE', async (ui, network) => {
    await submitFullDay(ui, network)
    day = await ui.page.locator('main input[type=date]').inputValue()
    assert.match(day, /^\d{4}-\d{2}-\d{2}$/)
    const table = ui.page.locator('main table').first()
    await expect(table.locator('tbody tr')).toHaveCount(10)
    await ui.click('下一页')
    await expect(table).toContainText('R' + String(10).padStart(63, '0'))
    await inspect(ui.page)
    await ui.page.setViewportSize({ width: 360, height: 820 })
    await inspect(ui.page)
    await ui.see('当日暂无核实流水')
  })
  await context.open('operator', async page => {
    const ui = await login(context.api, page, 'songyu')
    await ui.nav('资金对账')
    // 跨北京时间午夜时第二店默认日期会改变，必须显式复核第一店刚刚导入的记账日。
    await page.locator('main input[type=date]').fill(day)
    await ui.see('当天尚无核对记录')
    await ui.see('当日暂无核实流水')
  })
}
