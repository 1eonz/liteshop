/** 公开指引按词条键白名单索引，防止查询参数当成对象字段或任意跳转路径。 */
import { messages } from '../../i18n.ts';

export const guideKeys = ['health', 'care', 'delivery', 'service'] as const;
/** 公开主题键仅用于分包跳转和本地检索，不能传商品引用。 */
export type GuideKey = typeof guideKeys[number];

/** 深链不传主题或主题无效时返回总览，不能通过参数直达受限页面。 */
export function readGuideKey(value: string | undefined) {
  return guideKeys.find((key) => key === value);
}

/** 本地仅检索公开帮助标题和说明，不保存搜索历史或把输入拼进页面参数。 */
export function matchGuides(query: string) {
  const text = query.trim();
  return guideKeys.filter((key) => {
    const item = messages.topics[key];
    return [item.label, item.title, item.subtitle, ...item.sections.flat()].some((line) => line.includes(text));
  });
}
