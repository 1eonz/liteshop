/** 多岗协作的登录助手。每个场景在自己的回环店创建临时员工，浏览器之间不转交会话。 */
import { randomUUID } from 'node:crypto'
import { screen, inspectStorage } from '../support/ui.mjs'
import { login } from './actions.mjs'

/** 按岗位创建场景所需的员工。口令只留在本轮函数作用域，店主使用测试实例原有账号。 */
export async function provisionStaff(api, positions) {
  const users = {}
  for (const position of positions) {
    const member = { username: 'staff_' + position.toLowerCase(), password: randomUUID() }
    await api.admin('createStaff', { body: { ...member, position } })
    users[position] = member
  }
  return users
}

/** 从登录表单进入本店。只等待实际获得的第一个菜单，避免假定所有人都能看工作台。 */
export async function signInEmployee(ui, member) {
  const { page } = ui
  await ui.see('运营账号登录')
  await page.locator('input[name=shopCode]').fill('qihe')
  await page.locator('input[name=username]').fill(member.username)
  await page.locator('input[name=password]').fill(member.password)
  await ui.click('登录运营台')
  await page.locator('nav a').first().waitFor()
}

/** 同一批临时员工可多次登录，但每次打开独立页面。关闭前核对没有凭据或工作草稿落入存储。 */
export async function staffSessions({ api, open }, positions) {
  const users = await provisionStaff(api, positions)
  /** 只有显式要求店主时才使用店主账号，其余岗位按本次建员结果逐一登录。 */
  return async function asPosition(position, scenario) {
    await open('operator', async (page, network) => {
      const ui = screen(page)
      if (position === 'OWNER') await login(api, page)
      else await signInEmployee(ui, users[position])
      await scenario(ui, network)
      await inspectStorage(page, true)
    })
  }
}

/** 只操作当前对话框的具名表单字段，避免内层弹窗的同名输入误改外层。 */
export async function fillDialog(ui, values) {
  for (const [name, value] of Object.entries(values)) {
    await ui.dialog().locator('[name="' + name + '"]').fill(value)
  }
}
