/** 手填、微信地址和地址簿使用相同字段标签，联系方式仅为本次配送所需。 */
export const addressWords = {
  loading: '正在读取地址簿，也可直接填写收货信息。',
  labels: { name: '收货人', phone: '手机号码', province: '省份', city: '城市', district: '区县', detail: '详细地址' },
  hints: {
    name: '填写收货人姓名', phone: '11 位手机号码', province: '省、直辖市或自治区',
    city: '填写城市', district: '填写区县', detail: '街道、门牌号及房间号',
  },
  contact: '联系方式只用于配送，登录无需手机号。', manual: '手动填写', choose: '使用微信收货地址',
  chooseFail: '未能获取微信地址，已保留手填内容。', invalidName: '请填写收货人姓名。',
  invalidPhone: '请填写以 1 开头的 11 位手机号码。', invalidRegion: '请填写完整的省份、城市和区县。',
  invalidDetail: '详细地址至少填写两个字。', invalidLength: '地址内容过长，请缩短后重试。',
  invalidProvince: '请检查省份，填写省、直辖市或自治区的规范名称。',
  add: '新增收货地址', edit: '编辑收货地址', makeDefault: '设为默认地址', standard: '默认地址',
  saved: '从地址簿选择', current: '本单收货地址', transient: '本次手填内容仅用于本单，不自动保存到地址簿。',
  deleteHint: '确认删除这个地址？已提交的订单不受影响。', empty: '还没有保存地址', remove: '确认删除',
} as const;
