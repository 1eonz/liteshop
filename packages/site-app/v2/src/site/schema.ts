/** 官网布局的共同边界。构建、预览和导入均先验证再渲染，任何版本不符的内容只提示修正。 */
import { z } from 'zod'

export const pictures = ['ritual', 'care', 'towel', 'bottle', 'mask'] as const
export const sections = [
  'Section',
  'Divider',
  'Hero',
  'HeroSplit',
  'Features',
  'Stats',
  'LogoWall',
  'Testimonials',
  'Pricing',
  'FAQ',
  'ImageWithText',
  'ContactForm',
  'CTA',
] as const
export const themes = ['paper', 'tint', 'pine'] as const
export const motions = ['none', 'rise', 'fade', 'zoom'] as const

/** 保留短换行，拒绝 HTML、控制符和双向覆盖。组件只输出文字或白名单图片和本站路由。 */
const plain = (max: number, min = 0) =>
  z
    .string()
    .min(min)
    .max(max)
    .refine(
      (value) =>
        !/[<>\u202a-\u202e\u2066-\u2069]/u.test(value) &&
        ![...value].some((char) => char !== '\n' && char.charCodeAt(0) < 32) &&
        (!min || Boolean(value.trim())),
    )
const key = z
  .string()
  .max(48)
  .regex(/^[a-z][a-z0-9-]*$/)
const reserved = new Set([
  'admin',
  'studio',
  'api',
  'assets',
  'index',
  'public',
  'images',
  'static',
  'out',
  '_next',
  'robots',
  'sitemap',
  '404',
  '500',
  'constructor',
  'prototype',
  'con',
  'aux',
  'nul',
  'prn',
])
const slug = key.refine((value) => !reserved.has(value) && !/^(com|lpt)\d$/.test(value))
const action = z.object({ label: plain(24, 1), page: key, anchor: key.optional() }).strict()
const cell = z
  .object({
    title: plain(80, 1),
    body: plain(400),
    image: z.enum(pictures).optional(),
    value: plain(32).optional(),
    annual: plain(32).optional(),
  })
  .strict()
const block = z
  .object({
    version: z.literal(1),
    id: key,
    type: z.enum(sections),
    title: plain(80),
    body: plain(600).default(''),
    image: z.enum(pictures).default('care'),
    tone: z.enum(themes).default('paper'),
    motion: z.enum(motions).default('none'),
    links: z.array(action).max(2).default([]),
    items: z.array(cell).max(12).default([]),
    columns: z.union([z.literal(2), z.literal(3), z.literal(4)]).default(3),
    reverse: z.boolean().default(false),
    align: z.enum(['start', 'center']).default('start'),
  })
  .strict()
const meta = z
  .object({
    title: plain(90, 1),
    description: plain(220, 1),
    keywords: plain(140),
    image: z.enum(pictures),
    index: z.boolean(),
  })
  .strict()
const page = z
  .object({ id: key, slug, name: plain(18, 1), seo: meta, blocks: z.array(block).min(1).max(24) })
  .strict()
const layout = z
  .object({
    version: z.literal(1),
    brand: plain(24, 1),
    home: key,
    motion: z.boolean(),
    notFound: plain(80, 1),
    navbar: z
      .object({
        type: z.literal('Navbar'),
        version: z.literal(1),
        sticky: z.boolean(),
        cta: action.optional(),
      })
      .strict(),
    footer: z
      .object({
        type: z.literal('Footer'),
        version: z.literal(1),
        note: plain(120),
        copyright: plain(80),
        links: z.array(action).max(8),
      })
      .strict(),
    pages: z.array(page).min(2).max(12),
  })
  .strict()

/** 校验跨页面关系。导航按页面顺序生成，链接存页面 ID，调整 slug 或首页时不产生旧 URL。 */
export const projectSchema = layout.superRefine((site, ctx) => {
  const ids = new Set(site.pages.map((p) => p.id))
  const slugs = new Set(site.pages.map((p) => p.slug))
  const issue = (message: string) => ctx.addIssue({ code: 'custom', message })
  if (ids.size !== site.pages.length || slugs.size !== site.pages.length) issue('页面标识或路径重复。')
  if (!ids.has(site.home)) issue('首页已不存在。')
  const links = site.pages.flatMap((p) => p.blocks.flatMap((b) => b.links)).concat(site.footer.links)
  if (site.navbar.cta) links.push(site.navbar.cta)
  for (const l of links) {
    const target = site.pages.find((p) => p.id === l.page)
    if (!target || (l.anchor && !target.blocks.some((b) => b.id === l.anchor)))
      issue('仍有链接指向不存在的页面或区块。')
  }
  for (const p of site.pages) {
    if (new Set(p.blocks.map((b) => b.id)).size !== p.blocks.length) issue('同一页的区块标识不可重复。')
    if (p.blocks[0].type === 'Divider') issue('首个区块需要标题。')
    for (const b of p.blocks) {
      if (b.type !== 'Divider' && !b.title.trim()) issue('请填写区块标题。')
      if (
        ['Features', 'Stats', 'LogoWall', 'Testimonials', 'Pricing', 'FAQ'].includes(b.type) &&
        !b.items.length
      )
        issue('列表至少需要一项。')
    }
  }
})

/** 项目只保存可公开的品牌资料，访问者输入绝不进入项目。 */
export type Project = z.infer<typeof layout>
/** 页面、区块及项目内动作均从同一份校验规则推导。 */
export type WebPage = z.infer<typeof page>
/** 可插入官网正文的区块。 */
export type SiteBlock = z.infer<typeof block>
/** 编辑表单只允许配置站内动作。 */
export type Action = z.infer<typeof action>
/** 媒体清单仅指向随包静态插画。 */
export type Photo = z.infer<typeof cell>['image']
/** 可编辑的条目类型。 */
export type Cell = z.infer<typeof cell>

/** 通过规则再校验后调用，站内跳转无需拼接用户传入的 URL。 */
export function href(site: Project, link: Pick<Action, 'page' | 'anchor'>) {
  const destination = site.pages.find((p) => p.id === link.page)
  const route = destination && destination.id !== site.home ? '/' + destination.slug + '/' : '/'
  return link.anchor ? route + '#block-' + link.anchor : route
}

/** 限定单份配置大小，加载前即拒绝过大文件，避免编辑器和构建机意外耗尽资源。 */
export const MAX_BYTES = 512 * 1024
/** 从 JSON 文件读取兼容配置，异常不向访客透露原内容。 */
export function readProject(raw: string) {
  if (new TextEncoder().encode(raw).length > MAX_BYTES) throw new Error('页面配置超过 512 KiB。')
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    throw new Error('请选择有效的 JSON 文件。')
  }
  const result = projectSchema.safeParse(value)
  if (result.success) return result.data
  const first = result.error.issues[0]
  throw new Error(
    first.code === 'custom' && first.message !== 'Invalid input'
      ? first.message
      : '请检查字段、路径或版本。位置 ' + first.path.join('.'),
  )
}
