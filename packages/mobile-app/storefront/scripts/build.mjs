/**
 * 在独立 Node 进程执行 Taro CLI，显式传入环境，避免开发机的全局 CLI 或 NODE_ENV 误选发布配置。
 * 预检在 Taro 清理输出前执行，缺少发布参数不会覆盖上次构建。
 */
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolveEnvironment } from '../config/environment.ts';

const [platform, mode, watch] = process.argv.slice(2);
const environment = resolveEnvironment(platform, mode, process.env.STOREFRONT_API_ORIGIN, process.env.STOREFRONT_APP_ID);
const require = createRequire(import.meta.url);
const args = [require.resolve('@tarojs/cli/bin/taro'), 'build', '--type', environment.platform];
if (watch === '--watch' && environment.local) args.push('--watch');
const result = spawnSync(process.execPath, args, {
  // Taro 生成微信工程文件时优先读取 TARO_APP_ID，因此必须覆盖开发机可能残留的值。
  env: { ...process.env, STOREFRONT_MODE: mode, TARO_APP_ID: environment.appId ?? '' },
  stdio: 'inherit',
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
