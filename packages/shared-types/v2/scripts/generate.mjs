/**
 * 从本地 OpenAPI 同时生成 DTO、操作声明和可执行的路由表。
 * 生成器只在开发时使用。Taro 和 Vite 直接载入普通 JS，无需解析 YAML 或安装生成器。
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import openapiTS, { astToString } from 'openapi-typescript';
import { parse } from 'yaml';

const contract = new URL('../../../../docs/api-contracts/v2/openapi.yaml', import.meta.url);
const output = new URL('../generated/', import.meta.url);
const checkOnly = process.argv.includes('--check');
const source = parse(await readFile(contract, 'utf8'));
const banner = '/** 由 docs/api-contracts/v2/openapi.yaml 自动生成。变更契约后请运行 pnpm generate，勿手改。 */\n';

/**
 * 操作名同时供请求函数与类型索引使用。碰到重复 ID 或新的鉴权方案直接失败，
 * 防止被覆盖的路径或未识别的授权要求被静默编入客户端。
 */
function collectRoutes(document) {
  const routes = new Map();
  for (const [path, item] of Object.entries(document.paths)) {
    for (const [method, operation] of Object.entries(item)) {
      if (!['get', 'post', 'put', 'delete', 'patch', 'head', 'options', 'trace'].includes(method)) continue;
      const id = operation.operationId;
      if (!id || routes.has(id)) throw new Error(`操作名缺失或重复 ${method} ${path}`);
      const security = operation.security ?? document.security ?? [];
      const bearer = security.length === 1 && Object.keys(security[0]).join() === 'Bearer';
      if (security.length && !bearer) throw new Error(`请先适配 ${id} 的新鉴权方案`);
      routes.set(id, { method: method.toUpperCase(), path, bearer });
    }
  }
  return routes;
}

/**
 * 声明与 JS 共用字面量，避免为调用方手抄路径。路径保留 {id} 占位符，
 * 动态值由请求层按路径段编码。API_BASE 只带相对前缀，域名由宿主环境提供。
 */
function renderRoutes(routes, declaration) {
  const base = source.servers[0].url;
  if (base !== '/api/v2') throw new Error('本包只支持本地 v2 相对前缀');
  const assignment = declaration ? 'export declare const' : 'export const';
  const separator = declaration ? ': ' : ' = ';
  const lines = [
    banner,
    '/** 由宿主将该相对前缀拼接到当前 API 来源上。 */',
    `${assignment} API_BASE${separator}${JSON.stringify(base)};`,
    '/** 以 operationId 选择方法、路径模板与是否要求业务 Bearer 会话。 */',
    `${assignment} routes${separator}{`,
  ];
  for (const [id, route] of routes) {
    const key = JSON.stringify(id);
    const value = JSON.stringify(route);
    lines.push(declaration ? `  readonly ${key}: Readonly<${value}>;` : `  ${key}: ${value},`);
  }
  return [...lines, '};', ''].join('\n');
}

/** 检查模式不写文件。允许 Git 的 CRLF 换行，其他差异一律报错，避免测试偷偷修复过时声明。 */
async function emit(name, content) {
  const file = new URL(name, output);
  if (!checkOnly) return writeFile(file, content, 'utf8');
  const existing = await readFile(file, 'utf8');
  if (existing.replaceAll('\r\n', '\n') !== content) {
    throw new Error(`${name} 已落后于 OpenAPI，请运行 pnpm generate 并检查变更`);
  }
}

// 保留契约中的 DTO 大小写、可选参数和可空联合。枚举采用字面量，前端无需打包枚举对象。
const routes = collectRoutes(source);
const declarations = await openapiTS(source, {
  rootTypes: true,
  rootTypesNoSchemaPrefix: true,
  rootTypesKeepCasing: true,
  defaultNonNullable: false,
});
// 数值上下限等约束在 TS 中仍是 number。记录解析后契约的摘要，让这类变更也能触发只读检查。
const digest = createHash('sha256').update(JSON.stringify(source)).digest('hex');
if (!checkOnly) await mkdir(output, { recursive: true });
await emit('openapi.d.ts', banner + '/** 契约 SHA-256 ' + digest + ' */\n' + astToString(declarations));
await emit('routes.js', renderRoutes(routes, false));
await emit('routes.d.ts', renderRoutes(routes, true));
console.log(`v2 ${checkOnly ? '检查' : '生成'}通过，${Object.keys(source.components.schemas).length} 个模型，${routes.size} 个操作`);
