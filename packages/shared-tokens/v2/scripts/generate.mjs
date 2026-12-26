/**
 * 微信导航与 tabBar 不能解析 CSS 变量。从主题源提取纯色并生成原生配置，
 * 同时输出只读声明，供 Taro 配置文件与 Web 使用同一套语义名称。
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const source = new URL('../tokens.css', import.meta.url);
const output = new URL('../generated/', import.meta.url);
const checkOnly = process.argv.includes('--check');
const banner = '/** 从 tokens.css 自动生成。微信系统导航使用这些纯色值，修改主题后请运行 pnpm generate。 */\n';

/**
 * 提取单一主题块中逐行声明的颜色，严格使用微信可读取的 #RRGGBB。
 * 重名或 CSS 表达式会导致原生色与页面渲染不一致，因此立即中止，不写残缺文件。
 */
function extractPalette(css) {
  const colors = {};
  const lines = css.replace(/\/\*[\s\S]*?\*\//g, '').split(/\r?\n/);
  for (const line of lines) {
    if (!line.includes('--color-')) continue;
    const declaration = line.trim().match(/^--color-([a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6});$/);
    if (!declaration) throw new Error('颜色须单独一行，使用六位十六进制并以分号结尾');
    const [, token, value] = declaration;
    // 首版原生调用方使用 softDanger，其余名称按短横线转小驼峰，避免迁移时丢失警示色。
    const key = token === 'danger-soft' ? 'softDanger' : token.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
    if (Object.hasOwn(colors, key)) throw new Error(`请检查 --color-${token} 的重名映射`);
    colors[key] = value;
  }
  if (!Object.keys(colors).length) throw new Error('未读取到任何原生导航色，请检查 tokens.css');
  return colors;
}

/** 校验时只读。容忍不同平台检出时的换行差异，其他差异必须经重新生成和审阅。 */
async function emit(name, text) {
  const file = new URL(name, output);
  if (!checkOnly) return writeFile(file, text, 'utf8');
  const current = await readFile(file, 'utf8');
  if (current.replaceAll('\r\n', '\n') !== text) {
    throw new Error(`${name} 与主题源不一致，请运行 pnpm generate 并检查变更`);
  }
}

// 两个产物复用相同的字面量。运行时冻结色表，避免单个页面意外修改整个应用的主题。
const palette = extractPalette(await readFile(source, 'utf8'));
const object = JSON.stringify(palette, null, 2);
if (!checkOnly) await mkdir(output, { recursive: true });
await emit('palette.js', `${banner}export const palette = Object.freeze(${object});\n`);
await emit('palette.d.ts', `${banner}export declare const palette: Readonly<${object}>;\n`);
console.log(`v2 主题${checkOnly ? '检查' : '生成'}通过，${Object.keys(palette).length} 个原生颜色`);
