/** 统一导航标题不包含买家身份、订单或商品信息，禁分享交易与受控页面。 */
import { messages } from '../../i18n';

export default definePageConfig({
  // Taro 仅在明确启用时把 PageMeta 提升为微信模板的首节点，供规格抽屉锁定页面滚动。
  enablePageMeta: process.env.TARO_ENV === 'weapp',
  navigationBarTitleText: messages.product,
  enableShareAppMessage: false,
  enableShareTimeline: false,
});
