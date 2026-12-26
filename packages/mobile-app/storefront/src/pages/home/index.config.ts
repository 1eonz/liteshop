/** 首页由微信原生手势触发刷新，深色指示器在白底可辨，浏览器端不添加模拟手势。 */
export default definePageConfig({
  enablePullDownRefresh: process.env.TARO_ENV === 'weapp',
  backgroundTextStyle: 'dark',
});
