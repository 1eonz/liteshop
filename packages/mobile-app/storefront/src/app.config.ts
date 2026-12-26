/** Taro 按平台生成系统导航和四个原生入口。公开指引放服务分包，不进入首屏页面代码。 */
import { messages } from './i18n';
import { serviceRoot, guidePath, tabPath, tabs } from './routes';
import { palette } from './theme/palette';

export default defineAppConfig({
  pages: tabs.map(tabPath),
  subPackages: [{ root: serviceRoot, pages: [guidePath] }],
  window: {
    navigationBarTitleText: messages.brand,
    navigationBarBackgroundColor: palette.paper,
    navigationBarTextStyle: 'black',
    backgroundColor: palette.background,
  },
  tabBar: {
    color: palette.muted,
    selectedColor: palette.accent,
    backgroundColor: palette.paper,
    borderStyle: 'white',
    list: tabs.map((tab) => ({
      pagePath: tabPath(tab),
      text: messages[tab],
      iconPath: 'assets/tab/' + tab + '.png',
      selectedIconPath: 'assets/tab/' + tab + '-active.png',
    })),
  },
});
