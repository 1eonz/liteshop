/** 属性栏按组件种类生成有限选项。所有改动回交给编辑历史，表单不持有另一份布局。 */
import { useState } from 'react'
import { ArrowDown, ArrowUp, Copy, Trash2 } from 'lucide-react'
import type { StoreBanner, StoreBlock } from '@liteshop/shared-types/layout'
import Button from '../../../../components/Button'
import { editorCopy as copy } from '../copy'
import { canInsert } from '../model'
import type { LayoutAction, LayoutHistory } from '../model'

/** 选择器按选项位置取回字面量，避免把数量、列数或毫秒值存成字符串。 */
interface LayoutChoiceProps<T extends string | number> {
  label: string
  value: T
  options: readonly T[]
  display?: (value: T) => string
  onChange: (value: T) => void
}

/** 选项由已编译的组件代码提供，不允许填写任意地址和样式。 */
function LayoutChoice<T extends string | number>(props: LayoutChoiceProps<T>) {
  const { label, value, options, display, onChange } = props
  return <label className="field">{label}
    <select value={value} onChange={event => {
      const next = options[event.target.selectedIndex]
      if (next !== undefined) onChange(next)
    }}>
      {options.map(item => <option key={item} value={item}>{display ? display(item) : item}</option>)}
    </select>
  </label>
}

/** 单张广告和每张轮播图片使用相同素材及跳转能力。 */
interface BannerFieldsProps {
  banner: StoreBanner
  onChange: (banner: StoreBanner) => void
}

/** 更新单个素材或站内动作时保留同一帧的另一选项。 */
function BannerFields({ banner, onChange }: BannerFieldsProps) {
  return <>
    <LayoutChoice label={copy.art} value={banner.art} options={['RITUAL', 'CARE', 'HEALTH'] as const}
      display={art => copy.artwork[art]} onChange={art => onChange({ ...banner, art })} />
    <LayoutChoice label={copy.target} value={banner.target} options={['DAILY', 'CATALOG', 'GUIDE'] as const}
      display={target => copy.targets[target]} onChange={target => onChange({ ...banner, target })} />
  </>
}

/** 只接收已通过共享版本检查的区块。 */
interface BlockFieldsProps {
  block: StoreBlock
  onChange: (block: StoreBlock) => void
}

/** 轮播始终保留 2 至 5 帧，表单以秒展示、布局以毫秒保存。 */
function BlockFields({ block, onChange }: BlockFieldsProps) {
  switch (block.type) {
    case 'SEARCH':
      return <LayoutChoice label={copy.hint} value={block.hint} options={['PRODUCT', 'KEYWORD'] as const}
        display={hint => copy.hints[hint]} onChange={hint => onChange({ ...block, hint })} />
    case 'IMAGE_AD':
      return <BannerFields banner={block.banner} onChange={banner => onChange({ ...block, banner })} />
    case 'CAROUSEL':
      return <>
        <LayoutChoice label={copy.delay} value={block.intervalMs} options={[3000, 5000, 8000] as const}
          display={ms => ms / 1000 + copy.seconds} onChange={intervalMs => onChange({ ...block, intervalMs })} />
        {block.slides.map((slide, index) => (
          <fieldset key={index} className="studio-frame stack">
            <legend>{copy.slide}{index + 1}{copy.frame}</legend>
            <BannerFields banner={slide} onChange={banner => {
              const slides = block.slides.slice()
              slides[index] = banner
              onChange({ ...block, slides })
            }} />
            {block.slides.length > 2 && <Button variant="text" onClick={() => onChange({
              ...block, slides: block.slides.filter((_, position) => position !== index),
            })}>{copy.removeSlide}</Button>}
          </fieldset>
        ))}
        <Button disabled={block.slides.length >= 5} onClick={() => onChange({
          ...block, slides: [...block.slides, { art: 'CARE', target: 'DAILY' }],
        })}>{copy.addSlide}</Button>
      </>
    case 'PRODUCT_GRID':
      return <>
        <LayoutChoice label={copy.source} value={block.source} options={['FEATURED', 'DAILY'] as const}
          display={source => copy.sources[source]} onChange={source => onChange({ ...block, source })} />
        <LayoutChoice label={copy.quantity} value={block.count} options={[2, 4, 6, 8] as const}
          onChange={count => onChange({ ...block, count })} />
        <LayoutChoice label={copy.columns} value={block.columns} options={[1, 2] as const}
          onChange={columns => onChange({ ...block, columns })} />
      </>
    case 'SPACER':
      return <LayoutChoice label={copy.height} value={block.size} options={['SMALL', 'MEDIUM', 'LARGE'] as const}
        display={size => copy.heights[size]} onChange={size => onChange({ ...block, size })} />
  }
}

/** 由主画布控制当前选择，属性栏仅保留内容与样式的切换。 */
interface InspectorProps {
  frozen: boolean
  current: LayoutHistory['current']
  dispatch: (action: LayoutAction) => void
}

/** 键盘和窄屏均可用按钮排序，不依赖鼠标拖放。 */
export default function Inspector({ current, dispatch, frozen }: InspectorProps) {
  const [style, setStyle] = useState(false)
  const { selected, blocks } = current
  const index = blocks.findIndex(item => item.id === selected)
  const block = blocks[index]
  return <section className="studio-pane studio-inspector" aria-label={copy.properties} tabIndex={0}>
    <fieldset className="stack" disabled={frozen}>
      <h3>{block ? copy.types[block.type] : copy.properties}</h3>
      {!block ? <p className="muted">{copy.noSelection}</p> : <>
        <div className="studio-actions">
          <Button disabled={!index} onClick={() => dispatch({ kind: 'up' })}><ArrowUp aria-hidden />{copy.up}</Button>
          <Button disabled={index === blocks.length - 1} onClick={() => dispatch({ kind: 'down' })}>
            <ArrowDown aria-hidden />{copy.down}
          </Button>
          <Button disabled={!canInsert(blocks, block.type)} onClick={() => dispatch({ kind: 'copy' })}>
            <Copy aria-hidden />{copy.copy}
          </Button>
          <Button variant="outline-danger" onClick={() => dispatch({ kind: 'remove' })}>
            <Trash2 aria-hidden />{copy.remove}
          </Button>
        </div>
        <div className="studio-toggle">
          <Button aria-pressed={!style} onClick={() => setStyle(false)}>{copy.content}</Button>
          <Button aria-pressed={style} onClick={() => setStyle(true)}>{copy.style}</Button>
        </div>
        {style ? <LayoutChoice label={copy.background} value={block.preset} options={['PLAIN', 'TINT'] as const}
          display={preset => copy.preset[preset]} onChange={preset => dispatch({ kind: 'edit', block: { ...block, preset } })} />
          : <BlockFields block={block} onChange={next => dispatch({ kind: 'edit', block: next })} />}
      </>}
    </fieldset>
  </section>
}
