# 栖和 v2 主题

移动商城与运营后台在各自的 `package.json` 中使用 `"@liteshop/shared-tokens": "link:../../shared-tokens/v2"`。本目录的 `pnpm-workspace.yaml` 和锁文件独立于旧版。`tokens.css` 是唯一视觉值来源，`generated/` 保留可直接导入的原生色表和声明。

```ts
// 页面入口只需导入一次。page 覆盖微信页面，:root 覆盖 H5 与后台。
import '@liteshop/shared-tokens/tokens.css';
```

```ts
// 原生配置文件直接读取纯色，微信导航与 tabBar 无法使用 CSS 变量。
import { palette } from '@liteshop/shared-tokens';

export const navigation = {
  navigationBarBackgroundColor: palette.paper,
  backgroundColor: palette.background,
};
```

`package.json` 为 CSS 保留副作用，根入口提供预生成的 ESM 与只读 TypeScript 声明。颜色按短横线分词转为小驼峰，`--color-danger-soft` 延续首版名字 `palette.softDanger`。每个颜色在主题块内单独一行，以六位十六进制声明。其余排版、间距、圆角、尺寸和透明度变量直接由 CSS 消费。逻辑像素保持原值，宿主不做第二次尺寸转换。

## 本地验证

在本目录使用 Node 22.22.0 和 pnpm 9.15.0。Node 需要支持从配置脚本同步加载 ESM。只有测试使用 TypeScript 开发依赖，`tsconfig.json` 仅检查声明与原生配置示例，不编译宿主页面。

```powershell
# 检查现有生成文件和双端入口，不在验证前覆盖它们。
pnpm install --frozen-lockfile --ignore-scripts
pnpm test
# 调整 tokens.css 后重新生成和检查类型，再校验最终交付文件。
pnpm build
pnpm test
```

`pnpm generate` 读取主题并生成 `generated/palette.js` 与 `generated/palette.d.ts`。冲突命名或非法色值会中止生成。`pnpm check` 只读比对，忽略 CRLF 差异。`pnpm build` 先生成，再执行 `pnpm typecheck`。

`pnpm test` 连续执行只读检查、类型检查和 Node 测试，验证同步加载、ESM 导入、CSS 子路径、语义色映射、双端选择器、间距、触摸尺寸及常用文字对比度。宿主仍需单独验证 Taro 编译、微信真机表现和 Web 页面。
