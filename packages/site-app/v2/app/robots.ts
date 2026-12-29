/** 预览构建拒绝抓取。公开构建仅暴露实际使用的站点地图。 */
import type { MetadataRoute } from 'next'
import { origin } from '../src/site/load'
/** 页面自身可用 noindex 单独退出索引。 */
export default function robots(): MetadataRoute.Robots {
  return origin
    ? { rules: { userAgent: '*', allow: '/' }, sitemap: origin + '/sitemap.xml' }
    : { rules: { userAgent: '*', disallow: '/' } }
}
