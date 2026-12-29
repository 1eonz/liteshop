/** 结构化数据仅在已配置公开来源的静态包中生成。 */
import Website from '../components/Website'
import { project, origin } from './load'
import { href, type WebPage } from './schema'
/** 已经过路径匹配的页面。 */
interface PublishedPageProps {
  page: WebPage
}
/** 把品牌和面包屑以 JSON-LD 输出，转义小于号，避免中断 script 元素。 */
export default function PublishedPage({ page }: PublishedPageProps) {
  const list = page.id === project.home ? [page] : [project.pages.find((p) => p.id === project.home)!, page]
  const data = origin && {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Organization', name: project.brand, url: origin, logo: origin + '/images/brand.png' },
      {
        '@type': 'BreadcrumbList',
        itemListElement: list.map((p, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: p.name,
          item: origin + href(project, { page: p.id }),
        })),
      },
    ],
  }
  return (
    <>
      {data && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replaceAll('<', '\\u003c') }}
        />
      )}
      <Website site={project} page={page} />
    </>
  )
}
