/** 退回申请、仓配实收和财务退款分别表述。 */
export const returnCopy = {
  title: '整单退回', ticket: '退回工单', inspect: '登记实收', receipt: '实收凭证',
  received: '已实收', restocked: '合格复入', isolated: '隔离', pending: '待仓配验收',
  lot: '出库批号', original: '原出库件数', count: '实收件数', condition: '实物状态', choose: '请选择',
  conditions: { SEALED: '密封', OPENED: '开封', DAMAGED: '破损' },
  restock: '已核实密封合格，允许复入', split: '拆分同批', remove: '删除拆分',
  hint: '逐批清点全部实物，默认隔离。仅原退货条款有效、批次合格且可复售的密封日用品可勾选复入。',
  evidence: '验收依据编号', confirm: '确认已收齐整单并核实每项处置。实收仅登记一次，不会自动退款。',
  invalid: '请逐批核实封签、数量及处置。实收件数必须与各出库批次及整单完全一致。',
  submit: '确认登记实收',
} as const
