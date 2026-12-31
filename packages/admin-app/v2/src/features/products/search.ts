/** 商品工作区和仓配选品采用同一套显式搜索规则。编辑正文不会自动上传半个关键词。 */

// 对齐 listAdminProducts 的 q 上限，避免采购选品提交超出服务端 64 字符限制的查询。
export const PRODUCT_KEYWORD_LIMIT = 64

/**
 * 只合并同一页、同一关键词的在途读取。新词或回到第一页可以立即替代慢查询，
 * 已完成的查询也允许再次主动刷新，以便核实刚变动的批次和库存。
 */
export function productSearchIntent(draft: string, applied: string, page: number, fetching: boolean) {
  const keyword = draft.trim()
  if (keyword !== applied || page !== 1) return { action: 'apply', keyword } as const
  return { action: fetching ? 'wait' : 'refresh', keyword } as const
}
