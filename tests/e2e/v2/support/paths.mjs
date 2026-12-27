/** 从验收入口定位同一仓库的新版源码与产物，所有端口常量仅用于识别请求。 */
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

export const suite = fileURLToPath(new URL('../', import.meta.url))
export const root = join(suite, '../../..')
export const backend = join(root, 'backend/v2')
export const mobile = join(root, 'packages/mobile-app/storefront')
export const admin = join(root, 'packages/admin-app/v2')
export const output = {
  buyer: join(mobile, 'dist/h5'),
  operator: join(admin, 'dist'),
  public: join(mobile, 'dist/release/h5'),
  mini: join(mobile, 'dist/weapp'),
  wechat: join(mobile, 'dist/release/weapp'),
}

// 不直接连接预览端口。两个前端按真实 CORS 来源运行，网络层在连接前一律改送本次临时实例。
export const site = {
  buyer: 'http://127.0.0.1:4180',
  operator: 'http://127.0.0.1:4181',
  public: 'http://127.0.0.1:4180',
}
export const localApi = 'http://127.0.0.1:8110'
export const exampleApi = 'https://shop.example.org'
