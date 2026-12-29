/** 产物供静态 Web 服务器只读托管。受控图源仅有随站图片，不启用按请求取图和域名代理。 */
export default {
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  poweredByHeader: false,
  experimental: { cpus: 2 },
  reactStrictMode: true,
}
