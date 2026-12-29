/** 禁止草稿通过页面分享继续传播，离开或切后台后必须重新授权。 */
import { previewWords } from '../../words/preview';

export default definePageConfig({
  navigationBarTitleText: previewWords.title, enableShareAppMessage: false, enableShareTimeline: false,
});
