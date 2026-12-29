/** 只供 Next 在静态生成时读取受控配置。没有合法公开来源时保持本机预览，禁止生成占位域名。 */
import { readFileSync } from 'node:fs'
import type { Metadata } from 'next'
import { join } from 'node:path'
import { href, readProject, type WebPage } from './schema'

/** HTTPS 来源只接受站点根路径，不允许认证信息、查询串或片段。 */
export function publicOrigin(raw?: string) {
  if (!raw) return undefined
  const url = new URL(raw)
  if (url.protocol !== 'https:' || url.origin + '/' !== url.href || url.username || url.password)
    throw new Error('官网来源必须是 HTTPS 站点根地址。')
  return url.origin
}
export const origin = publicOrigin(process.env.SITE_ORIGIN)
export const project = readProject(readFileSync(join(process.cwd(), 'content/site.json'), 'utf8'))
export const home = project.pages.find((page) => page.id === project.home)!
/** 只为公开来源生成 canonical 和分享图片。未配置来源的导出可供本机审阅，不让搜索引擎收录。 */
export function metadataFor(page: WebPage): Metadata {
  const { seo } = page
  const title = seo.title.includes(project.brand) ? seo.title : seo.title + ' · ' + project.brand
  const index = Boolean(origin && seo.index)
  const common = {
    title,
    description: seo.description,
    keywords: seo.keywords,
    robots: { index, follow: index },
  }
  if (!origin) return common
  const url = origin + href(project, { page: page.id })
  const images = [origin + '/images/' + seo.image + '.jpg']
  return {
    ...common,
    alternates: { canonical: url },
    openGraph: {
      type: 'website',
      title,
      siteName: project.brand,
      description: seo.description,
      url,
      images,
      locale: 'zh_CN',
    },
    twitter: { card: 'summary_large_image', title, description: seo.description, images },
  }
}
