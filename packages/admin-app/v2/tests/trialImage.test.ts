/** 仅用本地字节检查预览响应边界，不创建真实微信授权、不保留可用小程序码。 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { trialImage } from '../src/pages/settings/editor/trialImage.ts'

const expiresAt = '2030-01-01T12:00:00+08:00'
const now = Date.parse(expiresAt) - 1
// 使用仓库普通图片核对真实 JPEG 帧头，测试数据不对应任何运营身份。
const sample = new URL('../src/pages/settings/editor/assets/care.jpg', import.meta.url)
const imageData = readFileSync(sample).toString('base64')

/** 返回值必须与原签发截止时刻相等。即使图片正确，也不允许迟到回包延长有效期。 */
test('体验版图片只在原授权有效期内可见，接受表示同一时刻的其他时区', () => {
  const image = { imageData, expiresAt: '2030-01-01T04:00:00Z' }
  assert.equal(trialImage(image, expiresAt, now), 'data:image/jpeg;base64,' + imageData)
  assert.equal(trialImage(image, expiresAt, now + 1), undefined)
  assert.equal(trialImage(image, expiresAt, now + 2), undefined)
  assert.equal(trialImage(image, '2030-01-01T12:00:30+08:00', now), undefined)
  assert.equal(trialImage(image, 'invalid', now), undefined)
})

/** 只接受规定大小的规范 JPEG 字节。Base64 形式相似、但无有效帧头的内容也必须拒绝。 */
test('体验版图片拒绝外部链接、伪造文件、超限和损坏的回包', () => {
  for (const bad of [
    'https://example.org/trial.jpg',
    'data:image/jpeg;base64,' + imageData,
    btoa('\xff\xd8\xff' + 'A'.repeat(40) + '\xff\xd9'),
    imageData.slice(0, -4),
    btoa('\xff\xd8\xff' + 'A'.repeat(512 * 1024) + '\xff\xd9'),
  ]) {
    assert.equal(trialImage({ imageData: bad, expiresAt }, expiresAt, now), undefined)
  }
})
