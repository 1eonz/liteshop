/** 地址簿与结算的纯逻辑。按 v2 限制约束字段长度，合法配送区域仍由服务端报价判断。 */
import type { Address } from '@liteshop/shared-types';
import { addressWords } from '../../words/address.ts';

export const fieldLimits = { name: 40, phone: 11, province: 32, city: 32, district: 32, detail: 160 } as const;
export const addressKeys = Object.keys(fieldLimits) as (keyof Address)[];
export const blankAddress: Address = { name: '', phone: '', province: '', city: '', district: '', detail: '' };

/** 复制允许提交的六项并去除首尾空白；订单请求不应带地址簿的 id 或默认标识。 */
export function cleanAddress(value: Address): Address {
  const { name, phone, province, city, district, detail } = value;
  return {
    name: name.trim(), phone: phone.trim(), province: province.trim(),
    city: city.trim(), district: district.trim(), detail: detail.trim(),
  };
}

/** 返回首个阻止提交的中文原因，空串表示通过本地格式校验。 */
export function addressError(raw: Address) {
  const value = cleanAddress(raw);
  if (!value.name) return addressWords.invalidName;
  if (!/^1\d{10}$/.test(value.phone)) return addressWords.invalidPhone;
  if (!value.province || !value.city || !value.district) return addressWords.invalidRegion;
  if (value.detail.length < 2) return addressWords.invalidDetail;
  if (addressKeys.some((key) => value[key].length > fieldLimits[key])) return addressWords.invalidLength;
  return '';
}

/** 简略地址不展示完整电话，编辑态才显示全量信息。 */
export function addressSummary(value: Address) {
  return value.name + ' · ' + value.phone.slice(0, 3) + '****' + value.phone.slice(-4)
    + ' · ' + value.province + value.city + value.district + value.detail;
}
