/** 经营服务、商品图库在不访问门店的情况下验证权限、图片和请求边界。 */
import test from 'node:test'
import assert from 'node:assert/strict'
import type { ArtworkResponse, OrderCareResponse, ServiceNotice } from '@liteshop/shared-types'
import {
  careDraft,
  checkedCare,
  pharmacyAvailable,
  retryAllowed,
} from '../src/features/care/policy.ts'
import {
  acceptedArtwork,
  currentArtwork,
  previewSource,
  uploadedKey,
} from '../src/pages/products/artwork.ts'
import { validHeader, validPixels } from '../src/pages/products/imageFile.ts'

const key = 'img_' + 'a'.repeat(32)

/** 缺少图库有效选择时，即便手工填入正确格式的编号也不能重新引用已停用图片。 */
test('上传素材跨店或换类失效，停用清除选中项，随包键不受影响', () => {
  const item: ArtworkResponse = { imageKey: key, department: 'DAILY', imageData: '' }
  const selection = { shop: 'qihe', item }
  assert.equal(currentArtwork('qihe', 'DAILY', selection), item)
  assert.equal(currentArtwork('songyu', 'DAILY', selection), undefined)
  assert.equal(currentArtwork('qihe', 'OTC', selection), undefined)
  assert.equal(currentArtwork('qihe', 'DAILY', undefined), undefined)
  assert.equal(acceptedArtwork(key, ['mask'], key), true)
  assert.equal(acceptedArtwork(key, ['mask']), false)
  assert.equal(acceptedArtwork('mask', ['mask']), true)
  for (const invalid of [
    key.toUpperCase(),
    key + 'a',
    key.slice(0, -1),
    key + '/a',
    'img_' + 'z'.repeat(32),
  ]) {
    assert.equal(uploadedKey(invalid), false)
  }
})

/** 请求返回只能形成固定 JPEG 前缀，解码层另由浏览器验证实际像素。 */
test('缩略图拒绝外部地址、错误格式、损坏结尾和超长内容', () => {
  const encoded = btoa('\xff\xd8\xff\xe0\xff\xd9')
  assert.equal(previewSource(key, encoded), 'data:image/jpeg;base64,' + encoded)
  for (const invalid of [
    'https://example.com/test.jpg',
    'data:image/png;base64,' + encoded,
    '/9j/AAAA',
    'a'.repeat(32769),
    '',
    '////++++',
    '/9j/==+#',
  ]) {
    assert.equal(previewSource(key, invalid), undefined)
  }
  assert.equal(previewSource('mask', encoded), undefined)
})

/** 声明了有效 MIME 仍需核对帧头、像素总量与文件体积，防止先解码再判断尺寸。 */
test('图片上传按字节与像素双限，PNG 和 JPEG 文件头不能互换', () => {
  assert.equal(validPixels(4096, 2048), true)
  for (const [width, height] of [
    [4096, 2049],
    [4097, 1],
    [1, 0],
    [2.5, 10],
  ] as const) {
    assert.equal(validPixels(width, height), false)
  }
  const png = new DataView(new ArrayBuffer(33))
  png.setUint32(0, 0x89504e47)
  png.setUint32(4, 0x0d0a1a0a)
  png.setUint32(8, 13)
  png.setUint32(12, 0x49484452)
  png.setUint32(16, 400)
  png.setUint32(20, 500)
  assert.equal(validHeader(png, 'image/png'), true)
  assert.equal(validHeader(png, 'image/jpeg'), false)
  const jpeg = new DataView(new ArrayBuffer(64))
  jpeg.setUint32(0, 0xffd8ffc2)
  jpeg.setUint16(4, 16)
  jpeg.setUint16(7, 300)
  jpeg.setUint16(9, 600)
  assert.equal(validHeader(jpeg, 'image/jpeg'), true)
  assert.equal(validHeader(jpeg, 'image/png'), false)
  jpeg.setUint16(4, 65535)
  assert.equal(validHeader(jpeg, 'image/jpeg'), false)
  assert.equal(validHeader(new DataView(new ArrayBuffer(768 * 1024 + 1)), 'image/png'), false)
})

/** 本次通知所属原单由接口返回，渠道状态与人工跟进结果分别维护。 */
function sampleCare(): OrderCareResponse {
  const notice: ServiceNotice = {
    id: 'a',
    orderId: 'order',
    createdAt: '',
    kind: 'RECALL',
    smsState: 'DISABLED',
    subscriptionState: 'FAILED',
  }
  return {
    orderId: 'order',
    notices: [notice],
    records: [],
    voucher: {
      orderNo: 'N',
      paidAt: '',
      paidCents: 100,
      refundedCents: 0,
      lines: [],
      shopName: '',
    },
  }
}

/** 同一原单的未决渠道可重试，已处置的召回禁止再次跟进或改回未触达。 */
test('通知操作校验原单、渠道、结果和处置状态', () => {
  const detail = sampleCare()
  const [notice] = detail.notices
  assert.ok(notice)
  assert.equal(checkedCare(detail, 'order', 'N'), detail)
  assert.throws(() => checkedCare(detail, 'other', 'N'))
  assert.throws(() => checkedCare(detail, 'order', 'different'))
  assert.equal(retryAllowed({ ...notice, subscriptionState: 'SIMULATED' }), false)
  assert.equal(retryAllowed({ ...notice, subscriptionState: 'PENDING' }), true)
  const retry = { kind: 'RETRY', noticeId: 'a', note: '核对' } as const
  assert.deepEqual(careDraft({ ...retry, outcome: 'CONTACTED' }, detail, false), retry)
  const follow = { kind: 'FOLLOW_UP', noticeId: 'a', note: '复核', outcome: 'DISPOSED' } as const
  assert.deepEqual(careDraft(follow, detail, false), follow)
  assert.equal(careDraft({ ...follow, outcome: undefined }, detail, false), undefined)
  detail.records.push({ ...follow, actorId: 'test', id: 'r', createdAt: '' })
  assert.equal(careDraft(follow, detail, false), undefined)
  assert.equal(careDraft(retry, detail, false), undefined)
  notice.orderId = 'other'
  assert.throws(() => checkedCare(detail, 'order', 'N'))
})

/** 在岗药师仍受经营资格、原单凭证及有效期约束，药学提交不能夹带跟进结果。 */
test('药学登记按当次资格和原单凭证判断', () => {
  const settings = { pharmacistOnDuty: true, otcEnabled: true, otcAllowed: true }
  assert.equal(pharmacyAvailable(settings), true)
  assert.equal(
    pharmacyAvailable({ ...settings, otcUntil: '2026-01-01T00:00:00Z' }, Date.UTC(2026, 0, 1)),
    false,
  )
  for (const field of ['otcAllowed', 'otcEnabled', 'pharmacistOnDuty']) {
    assert.equal(pharmacyAvailable({ ...settings, [field]: false }), false)
  }
  const draft = { kind: 'PHARMACY', note: '核实' } as const
  assert.deepEqual(
    careDraft({ ...draft, noticeId: 'a', outcome: 'CONTACTED' }, sampleCare(), true),
    draft,
  )
  assert.equal(careDraft(draft, sampleCare(), false), undefined)
  assert.equal(careDraft(draft, { ...sampleCare(), voucher: null }, true), undefined)
})
