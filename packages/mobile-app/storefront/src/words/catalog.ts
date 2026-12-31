/** 商品选购与药品专用提示，具体描述、价格、库存和警示由本店审核资料返回。 */
export const catalogWords = {
  results: '搜索结果',
  // 同一店铺当前可见分类与筛选下的商品总数，单位是商品条目，不代表库存。
  total: (count: number) => '共 ' + count + ' 款',
  search: '搜索商品名称', featured: '精选商品', all: '全部商品', allGroups: '全部分组', none: '没有找到商品',
  noneHint: '试试其他关键词，或清空搜索继续浏览。', clearSearch: '清空搜索',
  groupEmpty: '这个分组暂时没有商品', groupHint: '可以查看当前分类下的其他商品。', showGroups: '查看全部分组',
  noDepartmentItems: '这个分类暂无可展示的商品', noStoreItems: '本店暂无可展示的商品',
  reloadHint: '可以稍后再来，或刷新查看最新商品。', reload: '刷新商品',
  pageEmpty: '本页已没有商品', pageHint: '商品列表已更新，可返回第一页继续浏览。', firstPage: '返回第一页',
  closed: '本店暂未开放该分类。', browse: '去选购',
  department: { DAILY: '日常护理', PRIVATE: '私密专区', OTC: '非处方药' },
  services: '购物服务', from: '起', unavailable: '暂不可购买', stockOut: '当前规格暂时无货',
  refreshProduct: '商品可能已下架或需要确认访问条件。', details: '商品介绍',
  artworkPending: '部分商品资料暂未更新，可重新加载、查看其他分组或更新商城版本。',
  artworkUnavailable: '图片暂不可用',
  notPublic: '本页暂时无法展示该商品。请回首页查看其他商品，或前往微信小程序。',
  publicBrowse: '查看商品', prices: '规格与价格',
  approvalNo: '批准信息', manufacturer: '生产单位', instructions: '说明书', warning: '使用提示',
  returns: '包装与退换', specification: '选择规格', add: '加入购物车', buy: '立即购买',
  added: '已加入购物车', goCart: '查看购物车', choose: '请先选择可售规格。',
  contact: '咨询', stockEmpty: '无货', adjust: '所选数量超过当前可购上限，请减少数量。',
  // 摘要显示整份选购意图，切换规格时件数恢复为一。
  selected: (label: string, quantity: number) => label + ' × ' + quantity + ' 件',
  // 公开浏览仅说明规格库存和每单上限。药师离岗等情况下，有库存也不承诺当前可以购买。
  publicStock: (stock: number, limit: number) => '库存 ' + stock + ' 件，每单限 ' + limit + ' 件',
  // 可售量为规格库存，限额按同一商品的全部规格累计。
  remaining: (stock: number, limit: number) => '可售 ' + stock + ' 件，每单限 ' + limit + ' 件',
} as const;
