/** 统一导航标题不包含买家身份、订单或商品信息，禁分享交易与受控页面。 */
import { messages } from '../../i18n';

export default definePageConfig({
  navigationBarTitleText: messages.addresses,
  enableShareAppMessage: false,
  enableShareTimeline: false,
});
