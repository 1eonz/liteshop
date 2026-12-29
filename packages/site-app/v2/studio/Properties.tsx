/** 只向当前区块暴露生效字段。站点与页面属性在独立页签里维护。 */
import { Plus, Trash2 } from 'lucide-react'
import {
  motions,
  pictures,
  themes,
  type Project,
  type WebPage,
  type SiteBlock,
  type Cell,
} from '../src/site/schema'
import { photos } from '../src/site/content'
import { words, names, colors, motionsLabel } from './words'
import { Check, Field, Choice, Links } from './Fields'

/** 表单使用局部补丁，父层统一写入撤销历史。 */
interface PropertiesProps {
  site: Project
  page: WebPage
  block: SiteBlock
  mode: 'global' | 'page' | 'content'
  patch: (value: Partial<Project>) => void
  patchPage: (value: Partial<WebPage>) => void
  patchBlock: (value: Partial<SiteBlock>) => void
}
/** 页面使用与构建相同的图片和站内跳转清单。 */
export default function Properties({
  site,
  page,
  block,
  mode,
  patch,
  patchPage,
  patchBlock,
}: PropertiesProps) {
  if (mode === 'global')
    return (
      <>
        <h2>{words.global}</h2>
        <Field label={words.brand} value={site.brand} onChange={(brand) => patch({ brand })} />
        <Field label={words.missing} value={site.notFound} onChange={(notFound) => patch({ notFound })} />
        <Check label={words.enable} value={site.motion} onChange={(motion) => patch({ motion })} />
        <h2>{names.Navbar}</h2>
        <Check
          label={words.sticky}
          value={site.navbar.sticky}
          onChange={(sticky) => patch({ navbar: { ...site.navbar, sticky } })}
        />
        <Links
          site={site}
          entries={site.navbar.cta ? [site.navbar.cta] : []}
          limit={1}
          onChange={(links) => patch({ navbar: { ...site.navbar, cta: links[0] } })}
        />
        <h2>{names.Footer}</h2>
        <Field
          label={words.note}
          value={site.footer.note}
          onChange={(note) => patch({ footer: { ...site.footer, note } })}
        />
        <Field
          label={words.copyright}
          value={site.footer.copyright}
          onChange={(copyright) => patch({ footer: { ...site.footer, copyright } })}
        />
        <Links
          site={site}
          entries={site.footer.links}
          limit={8}
          onChange={(links) => patch({ footer: { ...site.footer, links } })}
        />
      </>
    )
  if (mode === 'page')
    return (
      <>
        <h2>{words.page}</h2>
        <Field label={words.pageName} value={page.name} onChange={(name) => patchPage({ name })} />
        <Field label={words.slug} value={page.slug} onChange={(slug) => patchPage({ slug })} />
        <button disabled={page.id === site.home} onClick={() => patch({ home: page.id })}>
          {words.makeHome}
        </button>
        <h2>{words.seo}</h2>
        {(['title', 'description', 'keywords'] as const).map((k) => (
          <Field
            key={k}
            label={k === 'title' ? words.heading : words[k]}
            value={page.seo[k]}
            multiple={k === 'description'}
            onChange={(v) => patchPage({ seo: { ...page.seo, [k]: v } })}
          />
        ))}
        <Choice
          label={words.image}
          items={pictures}
          value={page.seo.image}
          labels={photos}
          onChange={(image) => patchPage({ seo: { ...page.seo, image } })}
        />
        <Check
          label={words.index}
          value={page.seo.index}
          onChange={(index) => patchPage({ seo: { ...page.seo, index } })}
        />
      </>
    )
  const { type, items } = block
  const paired = type === 'ImageWithText' || type === 'HeroSplit'
  const editableList = ['Features', 'Stats', 'Testimonials', 'Pricing', 'FAQ', 'LogoWall'].includes(type)
  const gallery = type === 'Features' || type === 'LogoWall' || type === 'Testimonials'
  return (
    <>
      <h2>{names[type]}</h2>
      {type !== 'Divider' && (
        <>
          <Field label={words.heading} value={block.title} onChange={(title) => patchBlock({ title })} />
          <Field label={words.text} value={block.body} onChange={(body) => patchBlock({ body })} multiple />
          {(type === 'Hero' || paired) && (
            <Choice
              label={words.image}
              value={block.image}
              labels={photos}
              items={pictures}
              onChange={(image) => patchBlock({ image })}
            />
          )}
          {editableList && (
            <section>
              <h3>{words.items}</h3>
              {items.map((item, i) => {
                const update = (values: Partial<Cell>) =>
                  patchBlock({ items: items.map((a, j) => (i === j ? { ...a, ...values } : a)) })
                return (
                  <fieldset key={i}>
                    <Field label={words.heading} value={item.title} onChange={(title) => update({ title })} />
                    {type !== 'LogoWall' && (
                      <Field
                        label={words.text}
                        value={item.body}
                        multiple
                        onChange={(body) => update({ body })}
                      />
                    )}
                    {gallery && (
                      <Choice
                        label={words.image}
                        value={item.image ?? ''}
                        items={['', ...pictures] as const}
                        labels={{ '': words.noPicture, ...photos }}
                        onChange={(image) => update({ image: image || undefined })}
                      />
                    )}
                    {['Pricing', 'Stats'].includes(type) && (
                      <Field
                        label={words.value}
                        value={item.value ?? ''}
                        onChange={(value) => update({ value })}
                      />
                    )}
                    {type === 'Pricing' && (
                      <Field
                        label={words.annual}
                        value={item.annual ?? ''}
                        onChange={(annual) => update({ annual })}
                      />
                    )}
                    <button
                      disabled={items.length === 1}
                      onClick={() => patchBlock({ items: items.filter((_, j) => i !== j) })}
                    >
                      <Trash2 />
                      {words.removeItem}
                    </button>
                  </fieldset>
                )
              })}
              <button
                disabled={items.length >= 12}
                onClick={() => patchBlock({ items: [...items, { title: words.newItem, body: '' }] })}
              >
                <Plus />
                {words.add}
              </button>
            </section>
          )}
          <Links site={site} entries={block.links} limit={2} onChange={(links) => patchBlock({ links })} />
          <h2>{words.style}</h2>
          {type !== 'Hero' && (
            <Choice
              label={words.color}
              value={block.tone}
              items={themes}
              labels={colors}
              onChange={(tone) => patchBlock({ tone })}
            />
          )}
          <Choice
            label={words.align}
            value={block.align}
            items={['start', 'center'] as const}
            labels={{ start: words.start, center: words.center }}
            onChange={(align) => patchBlock({ align })}
          />
          <Choice
            label={words.motion}
            items={motions}
            value={block.motion}
            labels={motionsLabel}
            onChange={(motion) => patchBlock({ motion })}
          />
          {(gallery || type === 'Stats') && (
            <Choice
              label={words.columns}
              value={String(block.columns)}
              items={['2', '3', '4']}
              onChange={(value) => patchBlock({ columns: Number(value) as 2 | 3 | 4 })}
            />
          )}
          {paired && (
            <Check
              label={words.reverse}
              value={block.reverse}
              onChange={(reverse) => patchBlock({ reverse })}
            />
          )}
        </>
      )}
    </>
  )
}
