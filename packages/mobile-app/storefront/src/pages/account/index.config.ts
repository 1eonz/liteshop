/** 页面标题交给 Taro 编译为微信原生导航和 H5 文档标题。 */
import { messages } from '../../i18n';

// 当前页只需重新核对门店，个人资料按买家主动操作查询。
export default definePageConfig({
  navigationBarTitleText: messages.account,
  enablePullDownRefresh: process.env.TARO_ENV === 'weapp',
  backgroundTextStyle: 'dark',
});
