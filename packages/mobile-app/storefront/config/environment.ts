/**
 * 本地构建只连独立的模拟服务。仅在构建进程中验证发布参数，不把任意环境变量带进客户端。
 * 任一发布参数遗漏都拒绝编译，避免把本机地址、游客 AppID 或模拟入口交给真实用户。
 */
export function resolveEnvironment(
  platform: string | undefined,
  mode: string | undefined,
  origin?: string,
  appId?: string,
) {
  if (platform !== 'weapp' && platform !== 'h5') {
    throw new Error('请选择 weapp 或 h5 构建目标');
  }
  if (mode === 'local') {
    return { platform, local: true, apiBase: 'http://127.0.0.1:8110/api/v2', appId: 'touristappid' };
  }
  if (mode !== 'release' || !origin) {
    throw new Error('请通过 pnpm 构建脚本运行，正式构建需指定 STOREFRONT_API_ORIGIN');
  }

  // 只接受根域名形式的 HTTPS 地址。排除 IP、用户名、片段和本机开发后缀。
  const url = new URL(origin);
  if (
    url.protocol !== 'https:' || !/^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(url.hostname)
    || /\.(localhost|local|invalid|test)$/.test(url.hostname)
    || url.username || url.password || url.port || url.pathname !== '/' || url.search || url.hash
  ) {
    throw new Error('正式环境需要已配置的 HTTPS 服务域名，不能包含路径、端口、账号或本机地址');
  }
  if (platform === 'weapp' && !/^wx[0-9a-f]{16}$/.test(appId ?? '')) {
    throw new Error('正式微信构建需指定 STOREFRONT_APP_ID');
  }
  return { platform, local: false, apiBase: url.origin + '/api/v2', appId };
}
