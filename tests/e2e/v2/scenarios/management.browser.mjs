/** 店主维护档案、建员和改岗。用另一个浏览器保留原岗位草稿，验证撤权与本人改密两次清场。 */
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { expect } from '@playwright/test'
import { login, logout } from '../operator/actions.mjs'
import { fillDialog, signInEmployee } from '../operator/staff.mjs'
import { duringRequest, inspect, inspectStorage, screen } from '../support/ui.mjs'

export const title = '经营档案暂停受限销售，岗位变化撤销旧登录，个人改密后重新登录'

/** 北京时间的分项截止日故意设在总期限内，防止浏览器把当地时钟当成 UTC 提交。 */
async function saveProfile(api, ui, network) {
  const before = await api.request('getShop')
  assert.ok(before.privateEnabled && before.otcEnabled && before.pharmacistOnDuty)
  await ui.nav('门店经营')
  await ui.click('维护经营档案')
  const date = new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10)
  const localTime = date + 'T12:00'
  const evidence = 'LOCAL-REVIEW'
  await fillDialog(ui, { evidence, privateUntil: localTime, otcUntil: localTime, customerPhone: 'abcde' })
  await ui.dialog().locator('input[type=checkbox][required]').check()
  await ui.click('确认保存')
  await ui.see('客服电话至少含 5 个数字，可使用空格、加号、短横线或英文括号。')
  assert.equal(network.count('updateStoreProfile'), 0)
  await fillDialog(ui, { customerPhone: before.customerPhone })
  await inspect(ui.page)
  await ui.click('确认保存')
  await ui.see('档案已保存，两类销售已关闭，药师已离岗。核实许可后可重新设置经营开关。')
  assert.equal(network.count('getStoreProfile'), 1)
  assert.equal(network.count('updateStoreProfile'), 1)
  const profile = await api.admin('getStoreProfile')
  assert.equal(profile.evidence, evidence)
  for (const limit of [profile.privateUntil, profile.otcUntil]) {
    assert.equal(Date.parse(limit), Date.parse(localTime + ':00+08:00'))
  }
  const after = await api.request('getShop')
  assert.deepEqual([after.privateEnabled, after.otcEnabled, after.pharmacistOnDuty], [false, false, false])
  assert.ok(!JSON.stringify(after).includes(evidence))
  assert.equal((await api.request('listProducts', { query: { department: 'OTC' } })).total, 0)
}

/** 先让两次输入不一致，纠正后暂停一次请求，提交锁须覆盖整个等待期间。 */
async function createManager(ui, network, member) {
  await ui.nav('团队与岗位')
  await ui.see('店主本人')
  await ui.click('新增员工')
  await ui.dialog().locator('select').selectOption('MANAGER')
  await fillDialog(ui, { ...member, repeat: randomUUID() })
  await ui.click('确认保存')
  await ui.see('两次输入的密码不一致，请重新核对。')
  assert.equal(network.count('createStaff'), 0)
  await fillDialog(ui, { repeat: member.password })
  await duringRequest(network, 'createStaff', () => ui.click('确认保存'), async () => {
    await expect(ui.dialog().locator('button[type=submit]')).toBeDisabled()
  })
  await ui.see('员工已创建。')
  await ui.see(member.username)
  assert.equal(network.count('createStaff'), 1)
}

/** 店长在新建界面停留期间，店主独立降为客服。下次读取应退回登录页且不提交原有草稿。 */
async function changePosition(owner, staff, employee, network) {
  await staff.nav('商品与批次')
  const productUrl = staff.page.url()
  await staff.click('新建商品')
  await fillDialog(staff, { title: '店长未提交的商品草稿' })
  const row = owner.page.locator('tbody tr').filter({ hasText: employee.username })
  await owner.click('编辑员工', row)
  await owner.dialog().locator('select').selectOption('SUPPORT')
  await owner.dialog().locator('input[type=checkbox][required]').check()
  await owner.click('确认保存')
  await owner.see('员工已更新，原登录已撤销。')
  await expect(row).toContainText('客服')
  await staff.page.keyboard.press('Escape')
  await staff.click('刷新')
  await staff.see('运营账号登录')
  await expect(staff.page.locator('dialog')).toHaveCount(0)
  assert.equal(network.count('createProduct'), 0)
  await inspectStorage(staff.page, true)

  // 控制台应在前端即回到客服首个工作区，不能先读商品再隐藏。
  const reads = network.count('listAdminProducts')
  await signInEmployee(staff, employee)
  await staff.page.goto(productUrl)
  await expect(staff.page.locator('main h1')).toHaveText('订单与履约')
  await expect(staff.page.locator('nav a')).toHaveText(['订单与履约', '服务与退款'])
  await expect(staff.page.locator('input[name=title]')).toHaveCount(0)
  assert.equal(network.count('listAdminProducts'), reads)
}

/** 同一员工主动改密。先取消退出，确认时只发一次改密，需用新口令重新进入本店。 */
async function changeOwnPassword(ui, network, employee) {
  await ui.click('修改密码')
  await ui.page.keyboard.press('Escape')
  assert.equal(network.count('changePassword'), 0)
  await ui.click('修改密码')
  const password = randomUUID()
  await fillDialog(ui, { currentPassword: employee.password, newPassword: password, repeat: password })
  await ui.click('确认修改并退出')
  await ui.see('运营账号登录')
  assert.equal(network.count('changePassword'), 1)
  await inspectStorage(ui.page, true)
  await signInEmployee(ui, { username: employee.username, password })
  await expect(ui.page.locator('nav a')).toHaveCount(2)
  await logout(ui)
}

/** 两个页面共用一套测试门店，成员和经营状态由独立的只读核查会话校对。 */
export async function run({ api, open }) {
  await open('operator', async (page, network) => {
    const owner = await login(api, page)
    const employee = { username: 'local_manager', password: randomUUID() }
    await saveProfile(api, owner, network)
    await createManager(owner, network, employee)
    await open('operator', async (desktop, traffic) => {
      const staff = screen(desktop)
      await signInEmployee(staff, employee)
      await changePosition(owner, staff, employee, traffic)
      await changeOwnPassword(staff, traffic, employee)
    })
    const members = await api.admin('listStaff')
    assert.equal(members.total, 2)
    assert.equal(members.list.find(row => row.username === employee.username).position, 'SUPPORT')
    assert.equal(network.count('updateStaff'), 1)
    await logout(owner)
  })
}
