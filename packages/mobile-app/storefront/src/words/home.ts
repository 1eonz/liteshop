/** 首页素材说明与允许跳转的去向。布局只能选择这些词条，不能传入广告文案或外部网址。 */
import { catalogWords } from './catalog';

export const homeWords = {
  hints: { PRODUCT: catalogWords.search, KEYWORD: '输入关键词搜索' },
  art: { RITUAL: '护理时光', CARE: '日用好物', HEALTH: '健康服务' },
  target: { DAILY: catalogWords.department.DAILY, CATALOG: '全部分类', GUIDE: catalogWords.services },
  previous: '上一张', next: '下一张', pause: '暂停轮播', play: '开始轮播', more: '查看更多',
} as const;
