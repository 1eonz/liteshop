/**
 * 本地构建只连独立的模拟服务。仅在构建进程中验证发布参数，不把任意环境变量带进客户端。
 * 任一发布参数遗漏都拒绝编译，避免把本机地址、游客 AppID 或模拟入口交给真实用户。
 */
export function resolveEnvironment(
  platform: string | undefined,
  mode: string | undefined,
  origin?: string,
  appId?: string,
  merchantId?: string,
  shopCode = 'qihe',
) {
  if (platform !== 'weapp' && platform !== 'h5') {
    throw new Error('请选择 weapp 或 h5 构建目标');
  }
  if (mode === 'local') {
    // 两端的本机包都能演练买家流程，服务端仍须为本机模式才允许模拟登录。
    return {
      platform, local: true, publicOnly: false, origin: 'http://127.0.0.1:8110',
      appId: 'touristappid', merchantId: '', shopCode: 'qihe',
    };
  }
  if (mode !== 'release' || !origin) {
    throw new Error('请通过 pnpm 构建脚本运行，正式构建需指定 STOREFRONT_API_ORIGIN');
  }
  // 发布包只接受构建时的公开门店标识。扫码和路由均不能把会话带往另一个商家。
  if (!/^[a-z0-9-]{1,40}$/.test(shopCode)) {
    throw new Error('STOREFRONT_SHOP_CODE 只接受 1 至 40 个小写字母、数字或短横线');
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
  // 仅商户号参与微信收货组件的定位。未部署时保留查单能力，禁止客户端自行补全。
  if (platform === 'weapp' && merchantId && !/^\d{1,32}$/.test(merchantId)) {
    throw new Error('STOREFRONT_MERCHANT_ID 必须是公开商户号');
  }
  // 正式 H5 仅作公开浏览。此条件由经校验的构建目标决定，门店支付方式、路由与浏览器参数均不能放宽。
  return {
    platform, local: false, publicOnly: platform === 'h5', origin: url.origin, appId, shopCode,
    merchantId: platform === 'weapp' ? merchantId ?? '' : '',
  };
}
