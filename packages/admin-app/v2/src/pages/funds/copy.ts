/** 本地核实和渠道账单分开标记，避免把手工比较误作到账凭证。 */
import type { FundMismatch, FundKind } from '@liteshop/shared-types'

export const fundKindName = { CHARGE: '收款', REFUND: '退款' } satisfies Record<FundKind, string>
export const reasonName = {
  LOCAL_ONLY: '仅本店有记录', CHANNEL_ONLY: '仅渠道有记录', AMOUNT: '金额不符',
  CHANNEL_ID: '渠道流水不符', REVIEW: '异常入账待核实',
} satisfies Record<FundMismatch['reason'], string>

export const copy = {
  intro: '按北京时间选择本店记账日。核实时间和平台发生日可能跨天，请复核相邻两日。手工核对不代表平台结算。',
  day: '记账日', book: '本店资金流水', empty: '当日暂无核实流水', ref: '商户单号', channelId: '渠道流水',
  order: '原单引用', review: '待核实', status: '核实状态', confirmed: '已核实', amount: '金额',
  kind: '方向', upload: '导入标准行', select: '选择 CSV 文件', paste: '粘贴标准行', compare: '确认整日核对',
  introCsv: '只允许已拆分到本店、当日的完整标准行，最多 5,000 行。请勿导入跨店原始账单或买家信息。',
  columns: 'UTF-8 文本，每行依次为 CHARGE 或 REFUND、商户单号、渠道流水、正整数分。英文逗号分隔，可带下方表头。',
  preview: '核对预览', dayEmpty: '渠道没有流水时，仅填写表头并确认空账。',
  confirm: '确认以上为本店当日完整账单。核对将留存差异，不能自动改账。',
  blank: '确认渠道当日无流水，以空账核对本店全部流水。',
  tooLarge: '超过 5,000 行或文件超过 2 MiB，请核对文件，不能分批提交。',
  invalid: '标准行格式有误，请核对方向、标识和正整数分金额。', duplicate: '同方向存在重复商户单号或渠道流水。',
  readFailed: '无法读取 UTF-8 标准行，请检查文件后重试。', row: '异常行',
  latest: '最近核对记录', missing: '当天尚无核对记录', result: '核对编号', localCount: '本店笔数',
  channelCount: '渠道笔数', matched: '匹配笔数', differences: '差异笔数', reason: '差异原因',
  localAmount: '本店金额', channelAmount: '渠道金额', clean: '核对时未发现差异。', saved: '本次核对已留存，请按差异逐项复查。',
} as const
