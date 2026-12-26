/**
 * 对微信本地编译目录做离线检查。按文件字节数统计主包和分包，不能替代开发者工具的上传压缩分析。
 * 输出仅含相对路径、资源个数和大小，避免将构建环境信息写入日志。
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = 'dist/weapp';
const app = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8'));
const project = JSON.parse(readFileSync(join(root, 'project.config.json'), 'utf8'));
const groups = app.subPackages ?? app.subpackages ?? [];
const files = readdirSync(root, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => join(entry.parentPath, entry.name).replaceAll('\\', '/').slice(root.length + 1));

/** 强制本机构建使用游客身份，并保留域名校验以发现未获准的服务。 */
assert.equal(project.appid, 'touristappid');
assert.equal(project.miniprogramRoot, './');
assert.equal(project.setting.urlCheck, true);
assert.equal(app.tabBar.list.length, 4);
assert.equal(new Set(app.tabBar.list.map((item) => item.pagePath)).size, 4);
for (const item of app.tabBar.list) {
  assert.ok(app.pages.includes(item.pagePath), item.pagePath);
  // 使用编译后的页面配置确认手势已由微信接管，防止只有事件处理器而没有可触发的入口。
  const pageConfig = JSON.parse(readFileSync(join(root, item.pagePath + '.json'), 'utf8'));
  assert.equal(pageConfig.enablePullDownRefresh, true, item.pagePath);
  for (const icon of [item.iconPath, item.selectedIconPath]) {
    assert.ok(files.includes(icon), icon);
    const png = readFileSync(join(root, icon));
    assert.ok(png.length < 40 * 1024, icon);
    assert.equal(png.readUInt32BE(16), 81);
    assert.equal(png.readUInt32BE(20), 81);
  }
}

const pages = [...app.pages];
assert.ok(groups.length > 0, '缺少服务分包');
for (const group of groups) {
  for (const page of group.pages) pages.push(group.root + '/' + page);
}
for (const page of pages) {
  for (const extension of ['js', 'wxml', 'json']) {
    assert.ok(files.includes(page + '.' + extension), page + '.' + extension);
  }
}

// 提升到页面首节点的 PageMeta 才能锁定背景，PageContainer 负责系统返回和遮罩关闭。
const productTemplate = readFileSync(join(root, 'browse/product/index.wxml'), 'utf8');
const templates = readFileSync(join(root, 'base.wxml'), 'utf8');
assert.match(productTemplate, /<page-meta\b[^>]*page-style=/, '商品页未启用根节点滚动控制');
assert.match(templates, /<page-container\b/, '缺少微信原生抽屉容器');
assert.match(templates, /<scroll-view\b/, '缺少抽屉内部滚动容器');

// 仅报告超过 1 KiB 的相同文件，小型页面模板可能天然一致。此处不推断打包器内部模块是否重复。
const bytes = { main: 0 };
const digests = new Map();
let total = 0;
for (const file of files) {
  const binary = readFileSync(join(root, file));
  const name = groups.find((entry) => file.startsWith(entry.root + '/'))?.root ?? 'main';
  bytes[name] = (bytes[name] ?? 0) + binary.length;
  total += binary.length;
  if (binary.length <= 1024) continue;
  const key = createHash('sha256').update(binary).digest('hex');
  digests.set(key, [...(digests.get(key) ?? []), file]);
}
const duplicateFiles = Array.from(digests.values()).filter((paths) => paths.length > 1);
console.log(JSON.stringify({ pages, files: files.length, bytes, total, duplicateFiles }, null, 2));
