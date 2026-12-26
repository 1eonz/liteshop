/** 通过包导出检查移动与后台消费的主题，覆盖原生导航、触摸尺寸与常用文字配色。 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import test from 'node:test';
import { palette } from '@liteshop/shared-tokens';

const css = await readFile(new URL(import.meta.resolve('@liteshop/shared-tokens/tokens.css')), 'utf8');
const declarations = [...css.matchAll(/(--[\w-]+):\s*([^;]+);/g)];
const tokens = new Map(declarations.map(([, name, value]) => [name, value]));

// 同时覆盖原生配置的同步加载和 Web 模块导入。两种入口只能读取同一套颜色。
test('微信原生配置和 Web 使用同一份只读色表', () => {
  const require = createRequire(import.meta.url);
  assert.deepEqual(require('@liteshop/shared-tokens').palette, palette);
  assert.ok(Object.isFrozen(palette));
  const cssColors = [...tokens.keys()].filter((key) => key.startsWith('--color-'));
  assert.equal(cssColors.length, Object.keys(palette).length);
  for (const [key, value] of Object.entries(palette)) {
    const name = key === 'softDanger' ? 'danger-soft' : key.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase());
    assert.equal(tokens.get('--color-' + name), value);
    assert.match(value, /^#[0-9a-f]{6}$/i);
  }
});

// 断言原生和 Web 选择器都存在，避免选择器遗漏、重复定义或重复转换破坏页面尺寸。
test('主题保留双端根选择器、4px 间距和最小触摸目标', () => {
  assert.match(css, /page,\s*:root\s*\{/);
  assert.equal(tokens.size, declarations.length);
  for (const unit of [1, 2, 3, 4, 5, 6, 8, 12, 16, 24]) {
    assert.equal(tokens.get('--spacing-' + unit), unit * 4 + 'px');
  }
  assert.match(tokens.get('--size-touch'), /^\d+px$/);
  assert.ok(Number.parseInt(tokens.get('--size-touch'), 10) >= 44);
});

/** 将 #RRGGBB 转为 WCAG 相对亮度，三个通道须先从 sRGB 还原到线性空间。 */
function luminance(hex) {
  const [red, green, blue] = hex.slice(1).match(/../g).map((channel) => {
    const value = Number.parseInt(channel, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

// 四种正文色都应能放在四种浅色背景上，包含警示说明和次要信息的常规字号。
test('常规文字的 16 组前景背景对比度至少达到 4.5 比 1', () => {
  for (const text of ['text', 'muted', 'accent', 'danger']) {
    for (const surface of ['paper', 'background', 'tint', 'softDanger']) {
      const ratio = (luminance(palette[surface]) + 0.05) / (luminance(palette[text]) + 0.05);
      assert.ok(ratio >= 4.5, `${text} / ${surface} 仅为 ${ratio.toFixed(2)}`);
    }
  }
});
