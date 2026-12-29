/** 画布与预览共用的示意陈列。仅显示随包图和当前店铺核准图，不执行外部链接或查询买家。 */
import { useContext, useEffect, useState } from 'react'
import { Megaphone, Ticket } from 'lucide-react'
import { StudioImages } from './ArtworkPicker'
import { previewSource } from '../../../../features/artworks/preview'
import { ArrowRight, ChevronLeft, ChevronRight, Headset, Leaf, LockKeyhole, Search } from 'lucide-react'
import type { StoreBanner, StoreBlock } from '@liteshop/shared-types/layout'
import Button from '../../../../components/Button'
import { formatPrice } from '../../../../utils/format'
import { editorCopy as copy } from '../copy'
import care from '../assets/care.jpg'
import ritual from '../assets/ritual.jpg'
import health from '../assets/health.jpg'

const artwork = { RITUAL: ritual, CARE: care, HEALTH: health }

/** 预览只接收当前授权门店名称。 */
interface FixedShopAreaProps {
  shop: string
}

/** 固定门店区只显示当前授权店名和受保护位置，不导出或模拟资质。 */
export function FixedShopArea({ shop }: FixedShopAreaProps) {
  return <div className="studio-fixed">
    <div className="spread">
      <strong className="row"><Leaf aria-hidden />{shop}</strong>
      <span className="row small"><Headset aria-hidden />{copy.help}</span>
    </div>
    <div className="spread caption muted">
      <span className="row"><LockKeyhole aria-hidden />{copy.notice}</span>
      <span>{copy.categories} · {copy.services}</span>
    </div>
  </div>
}

/** 受控图文使用预览动作名称，不执行真实导航。 */
interface SampleImageProps {
  banner: StoreBanner
}

/** 宽图本身预留左侧文字位，其他素材使用下方图注避免对比度随图片变化。 */
function SampleImage({ banner }: SampleImageProps) {
  return <span className="studio-art" data-art={banner.art}>
    <img src={artwork[banner.art]} alt="" draggable={false} />
    <span className="studio-art-caption">
      <strong>{copy.artwork[banner.art]}</strong>
      <span className="row caption">{copy.targets[banner.target]}<ArrowRight aria-hidden /></span>
    </span>
  </span>
}

/** 预览才启用轮播控制，不在画布的选中按钮内再嵌按钮。 */
interface SampleCarouselProps {
  block: Extract<StoreBlock, { type: 'CAROUSEL' }>
}

/** 预览按编辑的时间档位轮换，减少动效时默认停播，手动切换暂停计时。 */
function SampleCarousel({ block }: SampleCarouselProps) {
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const { slides, intervalMs } = block

  /** 首尾相接，手动操作后不让计时器再覆盖选择。 */
  function step(delta: number) {
    setPlaying(false)
    setIndex(value => (value + delta + slides.length) % slides.length)
  }

  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => setIndex(value => (value + 1) % slides.length), intervalMs)
    return () => window.clearInterval(timer)
  }, [playing, intervalMs, slides.length])

  const frame = slides[index]
  if (!frame) return null
  return <>
    <SampleImage banner={frame} />
    <span className="spread">
      <Button className="icon-button" variant="text" aria-label={copy.previous} onClick={() => step(-1)}>
        <ChevronLeft aria-hidden />
      </Button>
      <span className="numeric small">{index + 1} / {slides.length}</span>
      <Button variant="text" onClick={() => setPlaying(value => !value)}>{playing ? copy.pause : copy.play}</Button>
      <Button className="icon-button" variant="text" aria-label={copy.next} onClick={() => step(1)}>
        <ChevronRight aria-hidden />
      </Button>
    </span>
  </>
}

/** 组件外壳决定是否允许预览中的手动切换，其余内容只用于查看排版。 */
interface StoreSampleProps {
  block: StoreBlock
  preview?: boolean
}

/** 所有示意商品和金额均来自编译时样例，布局文件不能携带商品标题和价格。 */
export default function StoreSample({ block, preview }: StoreSampleProps) {
  const images = useContext(StudioImages)
  switch (block.type) {
    case 'SEARCH': return <span className="studio-search row muted"><Search aria-hidden />{copy.hints[block.hint]}</span>
    case 'CAROUSEL': {
      if (preview) return <SampleCarousel block={block} />
      const first = block.slides[0]
      return first && <>
        <SampleImage banner={first} />
        <span className="studio-dots">{block.slides.map((_, i) => <i key={i} />)}</span>
      </>
    }
    case 'IMAGE_AD': return <SampleImage banner={block.banner} />
    case 'ARTWORK_AD': {
      const image = images.find(item => item.department === 'DAILY' && item.imageKey === block.imageKey)
      const source = previewSource(block.imageKey, image?.imageData)
      return <span className="studio-art">
        {source ? <img src={source} alt={copy.image} draggable={false} /> : <span>{copy.artworkMissing}</span>}
        <span className="studio-art-caption">{copy.targets[block.target]}<ArrowRight aria-hidden /></span>
      </span>
    }
    case 'COUPONS': return <span className="row accent"><Ticket aria-hidden />{copy.couponSlot}</span>
    case 'NOTICE': return <span className="row"><Megaphone aria-hidden />{block.text}</span>
    case 'RICH_TEXT':
      return <span className="studio-text" data-align={block.align}>
        {block.emphasis ? <strong>{block.text}</strong> : block.text}
      </span>
    case 'CATEGORY_NAV':
      return <span className="studio-nav" data-columns={block.columns}>
        {copy.sampleNav.map(item => <span key={item}>{item}</span>)}
      </span>
    case 'SPACER': return <span className="studio-space" data-size={block.size} />
    case 'PRODUCT_ROW':
    case 'PRODUCT_GRID':
      return <>
        <span className="spread"><strong>{copy.sources[block.source]}</strong><span className="muted">{copy.sample}</span></span>
        <span className="studio-products" data-columns={block.type === 'PRODUCT_ROW' ? 'row' : block.columns}>
          {Array.from({ length: block.count }, (_, i) => (
            <span className="studio-product" key={i}>
              <img alt="" src={i % 2 ? care : ritual} draggable={false} />
              <span className="small">{copy.sampleNames[i % copy.sampleNames.length]}</span>
              <strong className="accent numeric">{formatPrice(i % 2 ? 2490 : 1690)}</strong>
            </span>
          ))}
        </span>
      </>
  }
}
