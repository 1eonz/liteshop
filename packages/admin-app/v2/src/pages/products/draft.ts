/** 表单与完整商品草稿之间的转换。规格编号仅来自原始快照，不读取可编辑隐藏字段。 */
import type { AdminSku, Department, ProductCreate, SkuDraft } from '@liteshop/shared-types'
import { fieldValue } from '../../utils/form.ts'

/** 仅用 key 跟踪插入删除过程，服务端生成的新规格编号留到写后回读。 */
export interface SkuRow {
  key: string
  source?: AdminSku
}

/** 按当前表单的稳定行键提取数值，保留零件预警和原有 id。 */
export function skuDrafts(form: FormData, rows: SkuRow[]): SkuDraft[] {
  return rows.map(({ key, source }) => ({
    ...(source ? { id: source.id } : {}),
    label: fieldValue(form, key + '-label'),
    priceCents: Number(form.get(key + '-price')),
    weightGrams: Number(form.get(key + '-grams')),
    lowStockThreshold: Number(form.get(key + '-threshold')),
  }))
}

/** 同名规格按忽略大小写预检，终审以服务端 Unicode 归一化结果为准。 */
export function validSkus(skus: SkuDraft[]) {
  return skus.length > 0 && skus.length <= 50
    && new Set(skus.map(sku => sku.label.trim().toLowerCase())).size === skus.length
    && skus.every(sku => sku.label.trim() && Number.isInteger(sku.priceCents)
      && sku.priceCents > 0 && sku.priceCents <= 2147483647
      && Number.isInteger(sku.weightGrams) && sku.weightGrams > 0 && sku.weightGrams <= 1_000_000
      && Number.isInteger(sku.lowStockThreshold) && sku.lowStockThreshold >= 0 && sku.lowStockThreshold <= 1_000_000)
}

/** 只保留当前类目的字段，换类后不会误提交非处方药批准资料。 */
export function productDraft(form: FormData, department: Department, skus: SkuDraft[]): ProductCreate {
  return {
    department, categoryId: fieldValue(form, 'categoryId'), title: fieldValue(form, 'title'),
    subtitle: fieldValue(form, 'subtitle'), imageKey: fieldValue(form, 'imageKey'),
    description: fieldValue(form, 'description'), warning: fieldValue(form, 'warning'),
    approvalNo: department === 'OTC' ? fieldValue(form, 'approvalNo') : '',
    manufacturer: fieldValue(form, 'manufacturer'),
    instructions: department === 'OTC' ? fieldValue(form, 'instructions') : '',
    returnPolicy: fieldValue(form, 'returnPolicy'), maxPerOrder: Number(form.get('maxPerOrder')), skus,
  }
}
