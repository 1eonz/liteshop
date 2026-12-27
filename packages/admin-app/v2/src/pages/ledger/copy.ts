/** 库存业务按实物与锁定两本数量明细展示，隔离或召回不能误读成可售。 */
import type { InventoryEntry } from '@liteshop/shared-types'

export const movement = {
  RECEIVE: '入库', RESERVE: '占用', RELEASE: '释放', SHIP: '出库',
  RECALL: '召回', RETURN: '退回实收', QUARANTINE: '隔离', RESTOCK: '复入',
} satisfies Record<InventoryEntry['kind'], string>

export const copy = {
  intro: '按批次核对每次变化。实物与锁定量均为件，隔离不增加可售库存，迁移前无记录的操作不补造。',
  lot: '商品与批号', sku: '规格编号', order: '原单引用', type: '动作', quantity: '件数',
  physical: '实物变化 / 结余', locked: '锁定变化 / 结余', search: '查询流水', empty: '暂无对应库存流水',
} as const
