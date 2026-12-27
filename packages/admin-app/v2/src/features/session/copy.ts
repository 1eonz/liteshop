/** 个人账号和店主重置口令共用的规则与错误提示。 */
export const accountCopy = {
  password: '修改密码', current: '原密码', next: '新密码', repeat: '再次输入新密码',
  mismatch: '两次输入的密码不一致，请重新核对。',
  invalid: '密码至少 12 个字符，最多 72 个 UTF-8 字节，不可全为空格。',
  changed: '保存后所有旧登录都将失效，需要使用新密码重新登录。',
  different: '新密码不能与当前密码相同。', save: '确认修改并退出',
} as const
