/** 用宿主实际导入路径验证原生配置的颜色类型和首版语义名，无需安装 Taro 或 DOM 类型。 */
import { palette } from '@liteshop/shared-tokens';
import '@liteshop/shared-tokens/tokens.css';

// 微信系统导航与底部栏要求直接传色值，不能传 var(...) 或其他 CSS 表达式。
const navigation: readonly (`#${string}`)[] = [
  palette.paper, palette.background, palette.text, palette.muted, palette.accent,
  palette.danger, palette.softDanger, palette.tint, palette.line,
];

// @ts-expect-error 运行时色表已冻结，类型层也必须阻止写入。
palette.background = palette.background;
