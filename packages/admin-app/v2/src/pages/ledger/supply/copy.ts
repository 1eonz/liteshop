/** 本店进货、仓位和批次变动的界面词条。数量均以件为单位。 */
export const supplyCopy = {
  open: '采购与分仓', suppliers: '供应商', warehouses: '仓库', purchases: '采购单',
  addSupplier: '新增供应商', addWarehouse: '新增备货仓', edit: '编辑档案', enabled: '启用', inactive: '已停用',
  name: '名称', contact: '联系人', phone: '联系电话', address: '联系地址', note: '备注',
  create: '创建采购单', needSupplier: '请先登记有效供应商。', selectSku: '选择规格', search: '查询商品',
  keyword: '商品名称', product: '商品与规格', quantity: '采购件数', price: '采购单价（分）', amount: '单价',
  status: { PENDING: '待入库', RECEIVED: '已入库', CANCELLED: '已取消', RETURNED: '已退清' },
  actions: { RECEIVE: '采购实收', RETURN: '采购退货', CANCEL: '取消采购', COUNT: '盘点', TRANSFER: '调拨' },
  returned: '已退件数', returnedQuantity: '本次退回件数', reason: '操作依据', lot: '批号', expiry: '有效期至',
  summary: '实物 / 占用', available: '可移出', batches: '批次分仓', moves: '分仓流水', balances: '各仓库存',
  count: '实盘件数', transfer: '调拨件数', target: '目标仓库', difference: '差异', changes: '实物变化',
  operator: '经办人', empty: '暂无记录', saved: '操作已提交成功', batch: '查看分仓', noBatch: '暂无批次',
  amountLimit: '采购单按单一规格整批入主仓。', shelf: '主仓用于销售履约，备货仓实物不计入可售。',
} as const
