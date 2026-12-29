/** 仅在配置正式来源后列出允许索引的最终地址。 */
import type { MetadataRoute } from 'next'
import { project, origin } from '../src/site/load'
import { href } from '../src/site/schema'
/** 未指定 SITE_ORIGIN 时静态列表为空，避免把本机来源写入线上文件。 */
export default function sitemap(): MetadataRoute.Sitemap {
  if (!origin) return []
  return project.pages
    .filter((p) => p.seo.index)
    .map((p) => ({ url: origin + href(project, { page: p.id }) }))
}
