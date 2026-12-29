/** 首页固定词条与允许跳转的去向。门店公告和排版文字经共享校验后单独按纯文本展示。 */
import { catalogWords } from './catalog';

export const homeWords = {
  notice: '门店公告', coupons: '本店优惠券', benefitEntry: '前往我的 · 会员与优惠券', artwork: '本店推荐',
  hints: { PRODUCT: catalogWords.search, KEYWORD: '输入关键词搜索' },
  art: { RITUAL: '护理时光', CARE: '日用好物', HEALTH: '健康服务' },
  target: { DAILY: catalogWords.department.DAILY, CATALOG: '全部分类', GUIDE: catalogWords.services },
  previous: '上一张', next: '下一张', pause: '暂停轮播', play: '开始轮播', more: '查看更多',
} as const;
