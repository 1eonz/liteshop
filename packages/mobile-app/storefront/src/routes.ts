/** 公共页面路径只在这里维护，分包路径与 app.config.ts 使用同一名称。 */
export const tabs = ['home', 'catalog', 'cart', 'account'] as const;
export const serviceRoot = 'service';
export const guidePath = 'guide/index';

/** Taro 配置使用无前导斜杠的相对路径，实际导航时再补充斜杠。 */
export function tabPath(tab: typeof tabs[number]) {
  return 'pages/' + tab + '/index';
}
