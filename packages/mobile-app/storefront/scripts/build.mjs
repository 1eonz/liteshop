/**
 * 在独立 Node 进程执行 Taro CLI，显式传入环境，避免开发机的全局 CLI 或 NODE_ENV 误选发布配置。
 * 预检在 Taro 清理输出前执行，缺少发布参数不会覆盖上次构建。
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { Script } from 'node:vm';
import { resolveEnvironment } from '../config/environment.ts';
import { buildArtwork } from '../config/artwork.ts';

const [platform, mode, watch] = process.argv.slice(2);
const environment = resolveEnvironment(
  platform, mode, process.env.STOREFRONT_API_ORIGIN, process.env.STOREFRONT_APP_ID, process.env.STOREFRONT_MERCHANT_ID,
  process.env.STOREFRONT_SHOP_CODE, process.env.STOREFRONT_SHOPS,
);
const artwork = buildArtwork(environment, process.env.QIHE_APPROVED_ARTWORK, process.env.STOREFRONT_ARTWORK_DIR);
const require = createRequire(import.meta.url);
const args = [require.resolve('@tarojs/cli/bin/taro'), 'build', '--type', environment.platform];
if (watch === '--watch' && environment.local) args.push('--watch');
const started = Date.now();
const result = spawnSync(process.execPath, args, {
  // Taro 生成微信工程文件时优先读取 TARO_APP_ID，因此必须覆盖开发机可能残留的值。
  env: { ...process.env, STOREFRONT_MODE: mode, TARO_APP_ID: environment.appId ?? '' },
  stdio: 'inherit',
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;

/**
 * 部分 CLI 配置失败也会返回退出码 0。正式结束前检查本次入口及每个脚本的语法，
 * 避免把旧产物、空目录或被压缩器破坏的私有字段当作可用小程序；校验时不执行脚本。
 */
function verifyArtifacts() {
  const root = join(environment.local ? 'dist' : 'dist/release', environment.platform);
  const entry = join(root, environment.platform === 'weapp' ? 'app.json' : 'index.html');
  const metadata = statSync(entry);
  if (!metadata.size || metadata.mtimeMs < started) throw new Error('入口并非本次构建生成，请检查 Taro 输出');
  // 构建后再核对每张图，避免复制配置失效、额外素材或旧包残留进入用户设备。
  const assets = readdirSync(root, { recursive: true }).map((path) => path.replaceAll('\\', '/'))
    .filter((file) => file.startsWith('artwork/'));
  assert.deepEqual(assets.sort(), [...artwork.files.keys()].sort(), '请检查发布包素材范围');
  for (const [target, source] of artwork.files) {
    assert.ok(readFileSync(join(root, target)).equals(readFileSync(source)), '请核对核准图片与随包文件');
  }
  if (environment.platform === 'weapp') {
    // 本机与发布模式都核对最终产物。漏声明会导致授权失败，额外声明会意外扩大隐私接口范围。
    const app = JSON.parse(readFileSync(entry, 'utf8'));
    assert.deepEqual(app.requiredPrivateInfos, ['chooseAddress'], '小程序应仅声明微信收货地址接口');
  }
  const scripts = readdirSync(root, { recursive: true }).filter((file) => file.endsWith('.js'));
  if (!scripts.length) throw new Error('未找到页面脚本');
  for (const filename of scripts) {
    const source = readFileSync(join(root, filename), 'utf8');
    new Script(source, { filename });
  }
  console.log('已核验本次构建入口和 ' + scripts.length + ' 个脚本的语法。');
}

// 开发监听由 CLI 自行逐次更新，不能在监听阶段把尚未写完的文件视作正式产物。
if (!process.exitCode && !args.includes('--watch')) verifyArtifacts();
