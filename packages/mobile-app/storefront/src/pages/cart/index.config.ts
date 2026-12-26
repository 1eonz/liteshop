/** 页面标题交给 Taro 编译为微信原生导航和 H5 文档标题。 */
import { messages } from '../../i18n';

// 下拉后仅刷新本人的购物车，未登录时不触发任何写操作。
export default definePageConfig({
  navigationBarTitleText: messages.cart,
  enablePullDownRefresh: process.env.TARO_ENV === 'weapp',
  backgroundTextStyle: 'dark',
});
