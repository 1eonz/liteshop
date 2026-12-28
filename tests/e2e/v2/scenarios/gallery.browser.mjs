/** 从 tests/e2e/v2 运行 pnpm test gallery。只上传仓库演示图到本次测试店，不接触云存储或真实相册。 */
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { expect } from '@playwright/test'
import { buyer } from '../buyer/checkout.mjs'
import { login } from '../operator/actions.mjs'
import { fillDialog } from '../operator/staff.mjs'
import { mobile } from '../support/paths.mjs'
import { inspect, inspectStorage } from '../support/ui.mjs'

export const title = '本店图库上传断线重试、停用清空和买家核准图加载'
const name = '本机图库核对商品'

/** 上传回执用 imageKey 标识。第一次写入成功才丢弃回包，第二次须同时复用意图和服务端图片。 */
async function uploadAfterDisconnect(ui, network) {
  const replies = []
  network.intercept = async (operation, route, url) => {
    if (operation !== 'uploadArtwork') return false
    const response = await route.fetch({ url, maxRedirects: 0, maxRetries: 0 })
    assert.equal(response.status(), 200)
    const key = route.request().headers()['x-request-id']
    const { imageKey } = (await response.json()).data
    assert.ok(key && imageKey)
    replies.push({ key, imageKey })
    if (replies.length === 1) await route.abort('connectionreset')
    else await route.fulfill({ response })
    return true
  }
  try {
    await ui.click('上传并选用')
    await expect(ui.dialog()).toContainText('原内容重试会沿用本次请求标识')
    await ui.click('上传并选用')
    await expect(ui.page.locator('dialog[open]')).toHaveCount(1)
    assert.equal(replies.length, 2)
    assert.ok(replies[0].key === replies[1].key && replies[0].imageKey === replies[1].imageKey)
  } finally {
    network.intercept = undefined
  }
}

/** 尚未保存的选中图可以停用，商品草稿必须同步清空旧引用。换图后重新从图库选择。 */
async function chooseArtwork(ui, network) {
  const file = ui.page.locator('input[type=file]')
  const selection = ui.page.locator('input[name=imageKey]')
  await ui.click('本店商品图库')
  await ui.see('本类目暂无上传图。')
  await file.setInputFiles({ name: 'sample.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('invalid') })
  await ui.click('上传并选用')
  await ui.see('无法读取这张图片，请核对格式、文件大小和像素尺寸。')
  assert.equal(network.count('uploadArtwork'), 0)
  await file.setInputFiles(join(mobile, 'src/assets/ritual.jpg'))
  await ui.click('上传并选用')
  await expect(selection).toHaveValue(/^img_/)
  await ui.click('本店商品图库')
  await ui.click('停用图片')
  await ui.click('确认停用')
  await ui.see('本类目暂无上传图。')
  await expect(selection).toHaveValue('')
  assert.equal(network.count('archiveArtwork'), 1)
  await file.setInputFiles(join(mobile, 'src/assets/care.jpg'))
  await uploadAfterDisconnect(ui, network)
  await selection.fill('')
  await ui.click('本店商品图库')
  await expect(ui.dialog().locator('.artwork-gallery img')).toHaveCount(1)
  await inspect(ui.page)
  await ui.click('选用此图')
  await expect(selection).toHaveValue(/^img_/)
}

/** 用真实建品表单关联上传图。发布和备货沿用隔离管理员接口，买家必须从公开列表另行读取。 */
async function publishSample(api, ui) {
  await fillDialog(ui, {
    title: name, subtitle: '演示图', description: '仅供本机试用', maxPerOrder: '2', returnPolicy: '按批核实',
  })
  for (const [key, value] of Object.entries({ label: '演示装', price: '1100', grams: '100', threshold: '2' })) {
    await ui.dialog().locator('[name$="-' + key + '"]').fill(value)
  }
  await ui.click('保存草稿')
  await ui.see(name)
  const { list } = await api.admin('listAdminProducts')
  const draft = list.find(row => row.title === name)
  const gallery = await api.admin('listArtworks', { query: { department: 'DAILY', page: 1, size: 6 } })
  assert.equal(gallery.total, 1)
  assert.ok(draft.imageKey === gallery.list[0].imageKey)
  await api.admin('updateProduct', { id: draft.id, body: { revision: draft.revision, published: true } })
  const expiresOn = new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10)
  await api.admin('addBatch', { id: draft.skus[0].id, body: { lotNo: 'LOCAL-IMAGE', expiresOn, quantity: 3 } })
  return gallery.list[0].imageData
}

/** 对照重编码后的 JPEG 和实际解码尺寸，防止仅出现商品文字、旧图或占位图也通过。 */
export async function run({ api, open }) {
  let expected
  await open('operator', async (page, network) => {
    const ui = await login(api, page)
    await ui.nav('商品与批次')
    await ui.click('新建商品')
    await ui.dialog().locator('select').first().selectOption('DAILY')
    assert.equal(network.count('listArtworks'), 0)
    await chooseArtwork(ui, network)
    expected = await publishSample(api, ui)
    await inspectStorage(page, true)
  })
  await open('buyer', async page => {
    const ui = buyer(page)
    await page.getByPlaceholder('搜索商品名称').fill(name)
    await ui.see(name)
    const image = ui.item(name).locator('.product-tile__image img')
    await expect.poll(() => image.evaluate((node, data) =>
      node.src === 'data:image/jpeg;base64,' + data && node.complete && node.naturalWidth > 0, expected)).toBe(true)
    await inspectStorage(page)
  })
}
