/** 账号权限只在本店生效。角色摘要供开通前核对，授权仍以服务端结果为准。 */
import type { StaffCreate } from '@liteshop/shared-types'

export const roles = {
  MANAGER: '日常经营、发货、实收与受理售后，不可执行退款。',
  CATALOG: '分类、商品和规格维护，不可审核上架。',
  REVIEWER: '核对商品资料和决定上下架，不可编辑资料或库存。',
  WAREHOUSE: '入库、召回、出库、登记退回实物和查阅库存流水。',
  SUPPORT: '查阅订单与答复工单，不可交运、改价或退款。',
  FINANCE: '核实订单、答复工单、执行退款和核对资金。',
} satisfies Record<StaffCreate['position'], string>

export const copy = {
  intro: '每个账号只在本店生效。仅店主可维护员工，岗位调整和重置密码会撤销旧登录。',
  add: '新增员工', edit: '编辑员工', account: '运营账号', role: '岗位', status: '状态',
  owner: '店主本人', active: '已启用', disabled: '已停用', enabled: '允许登录本店',
  password: '初始密码', reset: '重置密码', created: '员工已创建。', updated: '员工已更新，原登录已撤销。',
  revoke: '确认撤销该员工所有旧登录，重新启用也需重新登录。',
  usernameHint: '小写字母开头，3 至 40 位，只能包含小写字母、数字、下划线和短横线。',
  choose: '选择岗位', missing: '请选择非店主岗位。', unchanged: '没有修改岗位、启用状态或密码。',
} as const
