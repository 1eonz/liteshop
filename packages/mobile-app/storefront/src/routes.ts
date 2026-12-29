/** 公共页面路径只在这里维护，分包路径与 app.config.ts 使用同一名称。 */
export const tabs = ['home', 'catalog', 'cart', 'account'] as const;
export const serviceRoot = 'service';
export const guidePath = 'guide/index';
// 此页仅由限时预览独立进入。普通购物场景不传递或拼接预览码。
export const previewPath = 'preview/index';

/** 三条次级业务路径分包，应用配置和导航由同一个白名单产生。 */
export const subpages = {
  product: 'browse/product/index',
  checkout: 'trade/checkout/index',
  addresses: 'trade/addresses/index',
  orders: 'orders/list/index',
  order: 'orders/detail/index',
} as const;

/** 只传公开引用，地址、购物明细与敏感搜索词不能进入页面参数。 */
export function sceneUrl(scene: keyof typeof subpages, id?: string) {
  return '/' + subpages[scene] + (id ? '?id=' + encodeURIComponent(id) : '');
}

/**
 * 普通商品页接受 v2 单段引用，小程序码只接受本店 32 位十六进制引用。
 * 路由已解析参数，不再解码或执行场景串。非法或冲突时返回空串，交给详情页显示安全返回入口。
 */
export function productReference(id?: string, scene?: string): string {
  if (id !== undefined && (
    typeof id !== 'string' || !id.trim() || Array.from(id).length > 64
    || id === '.' || id === '..' || /[\\/?#&=%]/.test(id) || /\s/.test(id)
  )) return '';
  if (scene === undefined) return id ?? '';
  if (typeof scene !== 'string' || !/^[a-f0-9]{32}$/i.test(scene)) return '';
  const reference = scene.toLowerCase();
  return id === undefined || id === reference ? reference : '';
}

/** Taro 配置使用无前导斜杠的相对路径，实际导航时再补充斜杠。 */
export function tabPath(tab: typeof tabs[number]) {
  return 'pages/' + tab + '/index';
}
