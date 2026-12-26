/** 页面标题交给 Taro 编译为微信原生导航和 H5 文档标题。 */
import { messages } from '../../i18n';

// 当前筛选可能包含受限商品，禁止微信转发和分享到朋友圈。
export default definePageConfig({
  navigationBarTitleText: messages.catalog,
  // 微信下拉重新查询当前分类和关键词，不重置筛选。
  enablePullDownRefresh: process.env.TARO_ENV === 'weapp',
  backgroundTextStyle: 'dark',
  enableShareAppMessage: false,
  enableShareTimeline: false,
});
