/** 通用交互、异常和恢复入口。服务端业务错误保留经过契约约束的中文说明。 */
export const feedback = {
  loading: '正在加载…', retry: '重新加载', failed: '操作未完成，请稍后重试。',
  network: '暂时无法连接门店，请检查网络后重试。', scopeChanged: '本次访问已变更，请重新确认。',
  loginAgain: '登录已失效，请重新登录。', unavailable: '当前环境暂不支持此操作。',
  cancel: '取消', confirm: '确认', back: '返回', close: '关闭', refresh: '刷新',
  remove: '移除', edit: '编辑', save: '保存', delete: '删除', next: '下一页', prev: '上一页',
  all: '全部', selected: '已选', select: '选择', add: '增加数量', subtract: '减少数量', quantity: '数量',
  count: (count: number) => '共 ' + count + ' 件', page: (page: number, total: number) => page + ' / ' + total,
} as const;
