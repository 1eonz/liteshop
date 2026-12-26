/** 购物车分区和金额说明。被隐藏的行不展示原标题、图片或历史价格。 */
export const cartWords = {
  allowed: '可以结算', blocked: '需要处理', hidden: '暂不可见的商品',
  summary: '商品合计', shipping: '运费在确认订单时计算', checkout: '去结算', selectAll: '全选',
  undoAll: '取消全选', overLimit: '每次最多结算 50 种规格，请分次选择。',
} as const;
