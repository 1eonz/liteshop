/** 商品编辑、审核和本店图库共用受控预览。校验或解码失败时只显示占位。 */
import { useState } from 'react'
import { previewSource } from '../artwork'
import { productCopy as copy } from '../copy'

/** 调用方须先核对店铺和类目。图像数据只允许规范化的 JPEG。 */
interface ArtworkPreviewProps {
  imageKey: string
  imageData?: string
}

/** 按编号记住加载失败的图片，切换到另一张图时不沿用错误提示。 */
export default function ArtworkPreview({ imageKey, imageData }: ArtworkPreviewProps) {
  const [failed, setFailed] = useState('')
  const source = previewSource(imageKey, imageData)
  if (!source || failed === imageKey) return <span className="hint">{copy.previewError}</span>
  return (
    <img
      className="artwork-preview"
      alt={copy.uploadedPreview}
      src={source}
      decoding="async"
      onError={() => setFailed(imageKey)}
    />
  )
}
