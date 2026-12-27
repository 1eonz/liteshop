/** 微信地址选择器的字段适配。先提取配送所需的六项，表单按手填规则整体验证后才能替换原稿。 */
import type Taro from '@tarojs/taro';
import type { Address } from '@liteshop/shared-types';

/** 宿主版本不同可能漏传字段。保留空值交给表单拒绝，不能把数字、对象或 undefined 转成地址文字。 */
function addressText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** 兼容两种选择器。不返回邮编、国标编码或平台状态，不将收货电话用于账户绑定。 */
export function mapWechatAddress(data?: Partial<Taro.chooseAddress.SuccessCallbackResult> | null): Address {
  // 微信定义 detailInfo 已含街道。只有该字段为空时才组合新选择器的街道和详情，禁止仅用街道充当门牌。
  const original = addressText(data?.detailInfo);
  const detail = addressText(data?.detailInfoNew);
  const street = addressText(data?.streetName);
  const needsStreet = detail && street && !detail.includes(street);
  return {
    name: addressText(data?.userName),
    phone: addressText(data?.telNumber),
    province: addressText(data?.provinceName),
    city: addressText(data?.cityName),
    district: addressText(data?.countyName),
    detail: original || (needsStreet ? street + detail : detail),
  };
}
