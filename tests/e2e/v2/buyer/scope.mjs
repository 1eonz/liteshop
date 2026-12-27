/** 用运营页面切换门店经营状态，保持买家留在原页面，观察定时复核后的实际入口和交易限制。 */
import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { inspect, inspectStorage, pulse } from '../support/ui.mjs'
import { login, logout } from '../operator/actions.mjs'
import { buyer } from './checkout.mjs'

/** 每轮配置只提交一次。等待保存提示消失再出现，避免把上一次成功误判为本次完成。 */
async function toggle(operator, traffic, ...names) {
  const { page, click, see } = operator
  const initial = traffic.count('updateSettings')
  for (const name of names) await page.getByRole('switch', { name, exact: true }).click()
  await see('修改尚未保存。')
  await expect(operator.text('经营设置已保存。')).toHaveCount(0)
  await click('保存设置')
  await see('经营设置已保存。')
  assert.equal(traffic.count('updateSettings'), initial + 1)
}

/** 先核对双类目，再依次仅经营药品、仅经营专区和仅日常商品，验证相互独立。 */
export async function scope({ api, open }) {
  await open('buyer', async (page, network) => {
    await page.clock.install()
    await page.setViewportSize({ width: 320, height: 732 })
    const { section, press, body, item, see, dialog } = buyer(page)
    await see('云柔洁面巾')
    await inspect(page)
    await section('私密专区')
    await press('确认已满')
    await press('温感按摩器')
    await press('立即购买')
    await dialog().waitFor()
    await open('operator', async (desktop, traffic) => {
      const operator = await login(api, desktop)
      await operator.nav('门店经营')
      await operator.see('经营开关')
      await inspect(desktop)
      await toggle(operator, traffic, '成人用品')
      await pulse(page, network)
      await see('商品可能已下架或需要确认访问条件。')
      await expect(page.locator('dialog[open]')).toHaveCount(0)
      assert.ok(!/温感按摩器|已确认成年|立即购买/.test(await body()))
      await press('回首页')
      await see('非处方药')
      assert.ok(!(await body()).includes('私密专区'))
      await section('非处方药')
      await press('维生素片')
      await expect(item('立即购买')).toBeEnabled()
      await toggle(operator, traffic, '药师在岗')
      await operator.see('仅展示，药师离岗')
      await pulse(page, network)
      await see('药师暂不在岗，暂停药品购买')
      await expect(item('立即购买')).toBeDisabled()
      await expect(item('加入购物车')).toBeDisabled()
      assert.ok((await body()).includes('维生素片'))
      await inspect(page)
      await toggle(operator, traffic, '非处方药', '成人用品')
      await pulse(page, network)
      await see('商品可能已下架或需要确认访问条件。')
      assert.ok(!/维生素片|立即购买/.test(await body()))
      await press('回首页')
      await see('私密专区')
      assert.ok(!(await body()).includes('非处方药'))
      await toggle(operator, traffic, '成人用品')
      await pulse(page, network)
      await expect.poll(async () => /私密专区|非处方药/.test(await body())).toBe(false)
      await see('云柔洁面巾')
      await logout(operator)
    })
    assert.equal(network.count('confirmAge'), 1)
    for (const operation of ['login', 'setCartItem', 'createQuote', 'createOrder']) {
      assert.equal(network.count(operation), 0)
    }
    await inspectStorage(page)
    await inspect(page)
  })
}
