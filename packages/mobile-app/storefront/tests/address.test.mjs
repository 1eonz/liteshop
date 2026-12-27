/** 只用虚构资料校验微信选址与共用表单的交界，避免平台增减字段导致配送信息误填。 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { mapWechatAddress } from '../src/platform/wechatAddress.ts';
import { addressError, fieldLimits } from '../src/features/address/model.ts';
import { addressWords } from '../src/words/address.ts';
import { platformResult } from '../src/platform/bridge.ts';

const base = {
  userName: ' 演示收件人 ', telNumber: '13000000000', provinceName: '浙江省',
  cityName: '演示市', countyName: '演示区', streetName: '示例街道',
};
const expected = {
  name: '演示收件人', phone: '13000000000', province: '浙江省',
  city: '演示市', district: '演示区', detail: '示例街道虚构路 8 号',
};

test('旧地址本身包含街道，同时有新字段也只保留六项完整配送资料', () => {
  const address = mapWechatAddress({
    ...base, detailInfo: ' ' + expected.detail + ' ', detailInfoNew: '虚构路 8 号',
    postalCode: '000000', nationalCode: '000000', errMsg: 'chooseAddress:ok',
  });
  assert.deepEqual(address, expected);
  assert.equal(addressError(address), '');
});

test('缺少旧详情时只补一次街道，不删去门牌和内部空格', () => {
  // 不同微信环境可能不返回旧字段，也可能返回空白，或者已经在新详情里带街道。
  for (const fields of [
    { detailInfoNew: ' 虚构路 8 号 ' },
    { detailInfo: ' ', detailInfoNew: expected.detail },
    { streetName: undefined, detailInfoNew: expected.detail },
    { detailInfo: expected.detail, streetName: undefined },
  ]) {
    assert.deepEqual(mapWechatAddress({ ...base, ...fields }), expected);
  }
});

test('微信回包异常、缺字段或只有街道时，手填校验拦截整份回填', () => {
  const complete = { ...base, detailInfo: expected.detail };
  for (const raw of [
    undefined, null, {}, base, { ...base, detailInfoNew: ' ' },
    { ...complete, telNumber: 13000000000 }, { ...complete, userName: {} },
    { ...complete, countyName: '  ' }, { ...complete, cityName: undefined },
    { ...complete, provinceName: false }, { ...complete, detailInfo: ['门牌号'] },
  ]) {
    assert.ok(addressError(mapWechatAddress(raw)));
  }
});

test('先拼接街道再检查长度，超出限制不可自动截断最后的门牌', () => {
  const detailInfoNew = '路'.repeat(fieldLimits.detail - base.streetName.length - 1) + '号';
  assert.equal(addressError(mapWechatAddress({ ...base, detailInfoNew })), '');
  const long = mapWechatAddress({ ...base, detailInfoNew: detailInfoNew + '楼' });
  assert.equal(long.detail.length, fieldLimits.detail + 1);
  assert.ok(long.detail.endsWith('号楼'));
  assert.equal(addressError(long), addressWords.invalidLength);
});

test('拒绝授权后到达的第二次成功回调不能恢复本次选址', async () => {
  // 拒绝后微信仍可能有 Promise 或回调返回。只接受第一次结果，保持本次填写方式不变。
  const result = platformResult(({ fail, success }) => {
    fail(new Error('取消授权'));
    success({ ...base, detailInfo: expected.detail });
  }).then(mapWechatAddress);
  await assert.rejects(result, /取消授权/);
});
