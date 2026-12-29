/** 只生成在配置中登记的页面。首页使用固定路由，其他页面按已校验的单段 slug 生成。 */
import { notFound } from 'next/navigation'
import { project, metadataFor } from '../../src/site/load'
import PublishedPage from '../../src/site/PublishedPage'

export const dynamicParams = false
const pages = project.pages.filter((page) => page.id !== project.home)
/** 构建时枚举全部静态页面，禁止临时生成未审核路径。 */
export function generateStaticParams() {
  return pages.map((page) => ({ slug: page.slug }))
}
/** Next 14 提供的动态路由入参。 */
interface PageProps {
  params: { slug: string }
}
/** 标题、摘要和内容必须从同一页取得。 */
function resolvePage({ params }: PageProps) {
  const page = pages.find((item) => item.slug === params.slug)
  if (!page) notFound()
  return page
}
/** 输出该页独立的搜索及分享元数据。 */
export function generateMetadata(props: PageProps) {
  return metadataFor(resolvePage(props))
}
/** 请求未命中的路径由导出站点的 404.html 承接。 */
export default function Article(props: PageProps) {
  return <PublishedPage page={resolvePage(props)} />
}
