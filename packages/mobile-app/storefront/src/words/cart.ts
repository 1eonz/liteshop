/** 购物车分区和金额说明。被隐藏的行不展示原标题、图片或历史价格。 */
export const cartWords = {
  allowed: '可选商品', blocked: '需要处理', hidden: '暂不可见的商品',
  summary: '合计', shipping: '运费另计', checkout: '去结算', selectAll: '全选',
  /** 数量以件计，勾选操作的读屏名称还需区分商品的不同规格。 */
  selected: (count: number) => '已选 ' + count + ' 件',
  choose: (title: string, label: string) => '选择' + title + ' ' + label,
  undoAll: '取消全选', overLimit: '每次最多结算 50 种规格，请分次选择。',
  adjust: '请先调整超限商品的数量或取消勾选。',
  review: '请重新加载购物车，核对最新件数后再结算。',
  saving: '正在更新购物车…',
  // 只调用于已经展示的商品，明确按同一商品合计，避免误解为单个规格的限制。
  productLimit: (title: string, count: number, limit: number) =>
    '「' + title + '」各规格已选 ' + count + ' 件，每单合计限 ' + limit + ' 件。请减少数量或取消勾选。',
} as const;
