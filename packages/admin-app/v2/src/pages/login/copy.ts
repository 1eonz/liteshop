/** 账号与门店输入说明，禁止在页面或示例中提供可用口令。 */
export const loginCopy = {
  title: '运营账号登录',
  intro: '使用分配的店号和本店运营账号登录。',
  store: '选择门店',
  username: '运营账号',
  usernameHint: '请输入账号',
  password: '登录密码',
  passwordHint: '请输入密码',
  show: '显示密码',
  hide: '隐藏密码',
  submit: '登录运营台',
  submitting: '正在登录…',
  private: '会话仅在当前页面有效，刷新后需重新登录。',
  code: '门店编号',
  hint: '使用分配的店号，限小写字母、数字和短横线。',
  missing: '请选择门店并填写有效的账号与密码。',
} as const

// 正式构建编译时移除快捷店号和本机演示提示。
export const shortcuts = __LOCAL__ ? [
  { code: 'qihe', name: '栖和' }, { code: 'songyu', name: '松屿' },
] : []
export const demoLabel = __LOCAL__ ? '本机演示' : ''
export const demoNote = __LOCAL__ ? '仅供本机演示，请勿录入真实顾客信息。' : ''
