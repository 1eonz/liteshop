/** 渠道只会收窄服务端的公开范围。正式 H5 不取得专区声明，也不从设备、网址或服务端支付设置推断买家权限。 */
import type { Department, ProductsResponse, ShopResponse } from '@liteshop/shared-types';

/** 同店先应用渠道限制再比较经营范围。仅在同一版本内忽略私密开关的单独变化，版本更新仍会清空旧检索。 */
export function channelShop(shop: ShopResponse, publicOnly: boolean) {
  return publicOnly ? { ...shop, privateEnabled: false, privateUntil: null } : shop;
}

/** 正式 H5 只展示日用和当前门店可公开展示的非处方药。药师离岗时仍保留合规说明与咨询资料。 */
export function publicDepartment(department: Department, otcEnabled: boolean) {
  return department === 'DAILY' || (department === 'OTC' && otcEnabled);
}

/** 分页由服务端先裁剪，正常响应沿用原总数。若意外收到非公开行，只保留当前安全结果，不展示原统计。 */
export function publicProducts(products: ProductsResponse, otcEnabled: boolean) {
  const list = products.list.filter((item) => publicDepartment(item.department, otcEnabled));
  const categories = products.categories?.filter((item) => publicDepartment(item.department, otcEnabled));
  const complete = list.length === products.list.length;
  if (complete && categories?.length === products.categories?.length) return products;
  return { ...products, list, ...(categories && { categories }), total: complete ? products.total : list.length };
}
