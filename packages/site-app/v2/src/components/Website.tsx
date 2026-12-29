/** 商家预览与静态页面共用的展示树。渲染器仅接收经过白名单验证的内容，不接收样式文本。 */
import { ArrowRight, ArrowUp } from 'lucide-react'
import { href, type WebPage, type Project, type SiteBlock } from '../site/schema'
import { photos, words } from '../site/content'
import Navigation from './Navigation'
import Motion from './Motion'
import { Questions, Contact, Prices } from './Interactive'

/** 本地编辑器以同一结构预览，不启用全局滚动监听。 */
interface WebsiteProps {
  site: Project
  page: WebPage
  preview?: boolean
}
/** 文字内容和按钮由当前区块提供，页面首个标题作为唯一一级标题。 */
interface BandProps {
  site: Project
  block: SiteBlock
  first: boolean
}

/** 展示区域含标题、补充说明和受控跳转，长文字由排版样式负责换行。 */
function Caption({ site, block, first }: BandProps) {
  const Heading = first ? 'h1' : 'h2'
  return (
    <div className="brand-caption">
      <Heading>{block.title}</Heading>
      {block.body && <p>{block.body}</p>}
      {block.links.length > 0 && (
        <div className="brand-actions">
          {block.links.map((link, index) => (
            <a className="brand-action" key={index} href={href(site, link)}>
              {link.label}
              <ArrowRight aria-hidden />
            </a>
          ))}
        </div>
      )}
    </div>
  )
}

/** 展示条目按区块语义输出。访客评价只来自商家录入，示例页面不编造客户和评分。 */
function Collection({ block }: { block: SiteBlock }) {
  return (
    <div className="brand-collection" data-columns={block.columns}>
      {block.items.map((item, index) => {
        const media = item.image && (
          <img src={'/images/' + item.image + '.jpg'} alt={photos[item.image]} loading="lazy" />
        )
        if (block.type === 'Testimonials')
          return (
            <figure key={index}>
              <blockquote>{item.body}</blockquote>
              <figcaption>
                {media}
                {item.title}
              </figcaption>
            </figure>
          )
        if (block.type === 'LogoWall')
          return (
            <figure key={index}>
              {media}
              <figcaption>{item.title}</figcaption>
            </figure>
          )
        return (
          <article key={index}>
            {media}
            {item.value && <strong>{item.value}</strong>}
            <h3>{item.title}</h3>
            {item.body && <p>{item.body}</p>}
          </article>
        )
      })}
    </div>
  )
}

/** 每区块具名锚点由页面内唯一 ID 生成。图片只来自固定枚举，大图优先，非首屏延后加载。 */
function Band(props: BandProps) {
  const { block, first } = props
  const { type, image } = block
  const id = 'block-' + block.id
  if (type === 'Divider') return <hr className="brand-rule" id={id} />
  const illustrated = ['Hero', 'HeroSplit', 'ImageWithText'].includes(type)
  return (
    <section
      id={id}
      data-type={type}
      data-tone={block.tone}
      data-reverse={block.reverse}
      data-align={block.align}
      data-motion={block.motion}
      className="brand-band"
    >
      <div className="brand-width brand-content">
        <Caption {...props} />
        {illustrated && (
          <img
            className="brand-photo"
            alt={photos[image]}
            src={'/images/' + image + '.jpg'}
            loading={first ? 'eager' : 'lazy'}
          />
        )}
        {['Features', 'Stats', 'LogoWall', 'Testimonials'].includes(type) && <Collection block={block} />}
        {type === 'FAQ' && <Questions items={block.items} />}
        {type === 'Pricing' && <Prices items={block.items} />}
        {type === 'ContactForm' && <Contact />}
      </div>
    </section>
  )
}

/** 二级标题从页面首段之后开始，页脚导航与主导航使用独立可访问名称。 */
export default function Website({ site, page, preview = false }: WebsiteProps) {
  return (
    <div className="brand-site" id="brand-top">
      <a className="brand-skip" href="#brand-main">
        {words.skip}
      </a>
      <Navigation
        brand={site.brand}
        sticky={site.navbar.sticky}
        current={page.id}
        home={href(site, { page: site.home })}
        entries={site.pages.map((item) => ({
          id: item.id,
          name: item.name,
          url: href(site, { page: item.id }),
        }))}
        cta={site.navbar.cta && { name: site.navbar.cta.label, url: href(site, site.navbar.cta) }}
      />
      <main id="brand-main">
        {page.blocks.map((block, index) => (
          <Band key={block.id} first={index === 0} site={site} block={block} />
        ))}
      </main>
      <footer className="brand-footer">
        <div className="brand-width">
          <div>
            <strong>{site.brand}</strong>
            <p>{site.footer.note}</p>
          </div>
          <nav aria-label={words.footer}>
            {site.footer.links.map((link, index) => (
              <a key={index} href={href(site, link)}>
                {link.label}
              </a>
            ))}
          </nav>
          <div className="brand-end">
            <span>
              {words.copyright} {site.footer.copyright}
            </span>
            <a href="#brand-top">
              {words.top}
              <ArrowUp aria-hidden />
            </a>
          </div>
        </div>
      </footer>
      {!preview && site.motion && <Motion />}
    </div>
  )
}
