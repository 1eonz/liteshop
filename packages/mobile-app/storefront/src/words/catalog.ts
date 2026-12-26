/** 商品选购与药品专用提示，具体描述、价格、库存和警示由本店审核资料返回。 */
export const catalogWords = {
  search: '搜索商品名称', featured: '精选商品', all: '全部商品', none: '没有找到商品',
  noneHint: '可更换关键词或查看其他分类。', closed: '本店暂未开放该分类。', browse: '去选购',
  department: { DAILY: '日常护理', PRIVATE: '私密专区', OTC: '非处方药' },
  services: '购物服务', from: '起', unavailable: '暂不可购买', stockOut: '当前规格暂时无货',
  refreshProduct: '商品可能已下架或需要确认访问条件。', details: '商品介绍',
  approvalNo: '批准信息', manufacturer: '生产单位', instructions: '说明书', warning: '使用提示',
  returns: '包装与退换', specification: '选择规格', add: '加入购物车', buy: '立即购买',
  added: '已加入购物车', goCart: '查看购物车', choose: '请先选择可售规格。',
  contact: '咨询', stockEmpty: '无货', adjust: '所选数量超过当前可购上限，请减少数量。',
  // 摘要显示整份选购意图，切换规格时件数恢复为一。
  selected: (label: string, quantity: number) => label + ' × ' + quantity + ' 件',
  // 可售量为规格库存，限额按同一商品的全部规格累计。
  remaining: (stock: number, limit: number) => '可售 ' + stock + ' 件，每单限 ' + limit + ' 件',
} as const;
