/** 草稿核对和授权失效提示。不得拼接场景码、订单或门店人员身份。 */
export const previewWords = {
  title: '本店装修预览', code: '限时预览码', open: '打开预览', close: '退出预览',
  unavailable: '授权已失效或暂时无法核验，请重新获取预览码。', readonly: '未发布 · 只读预览',
  channel: '请在小程序中核对限时预览。', products: '示例商品', categories: '分类导航',
  row: '横滑商品', grid: '商品网格', expires: '有效期至',
} as const;
