/** 访客身份、声明、门店公示和联系渠道。真实身份与本机模拟入口分开标注。 */
export const storeWords = {
  login: '微信登录', demoLogin: '本地模拟登录', logout: '退出登录', signedIn: '已登录',
  loginPrompt: '登录后可保存购物车、收货地址并查看订单。登录无需手机号。',
  loginUnavailable: '请在微信小程序内登录。本页可继续浏览公开商品。',
  logoutFailed: '本机已退出，门店尚未确认注销。',
  loginHint: '登录后请重新确认操作，当前规格会保留。',
  private: '私密专区', access: '访问条件', privateHistory: '查阅本人历史明细',
  privateBody: '本区域仅限年满 18 周岁的用户。确认仅在本次访问的有效期内生效，退出后会清除专区浏览内容和选择。',
  historyBody: '本人已购的部分明细需要年龄声明。确认后可查阅原订单和申请服务，当前销售范围不变。',
  accept: '确认已满 18 周岁', decline: '返回普通商城', leave: '退出专区', active: '已确认成年',
  historyHidden: '部分明细已隐藏，以下金额包含全部商品及运费。',
  official: '门店公示', consult: '药学咨询', help: '联系门店', pharmacy: '药学服务',
  onDuty: '药师在岗', offDuty: '药师暂不在岗，暂停药品购买', servicePhone: '服务电话',
  shop: '当前门店', change: '切换门店', switchHint: '切换后需在新门店重新登录，当前选择会清空。',
  stores: { qihe: '栖和', songyu: '松屿' },
  accountHelp: '可在原订单查看物流、申请售后和查询退款。',
  addressHelp: '管理收货信息和默认地址', orderHelp: '付款、物流、收货与售后', guideHelp: '选购指南、包装与售后须知',
} as const;
