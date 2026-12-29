/** Taro 按平台生成系统导航和四个原生入口。公开指引放服务分包，不进入首屏页面代码。 */
import { messages } from './i18n';
import { serviceRoot, guidePath, previewPath, subpages, tabPath, tabs } from './routes';
import { palette } from '@liteshop/shared-tokens';

export default defineAppConfig({
  pages: tabs.map(tabPath),
  // 微信按编译后 app.json 检查地址接口权限。仅在买家主动选址时读取，不申请定位或手机号授权。
  requiredPrivateInfos: ['chooseAddress'],
  subPackages: [
    { root: serviceRoot, pages: [guidePath, previewPath] },
    ...['browse', 'trade', 'orders'].map((root) => ({
      root, pages: Object.values(subpages).filter((path) => path.startsWith(root + '/')).map((path) => path.slice(root.length + 1)),
    })),
  ],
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
