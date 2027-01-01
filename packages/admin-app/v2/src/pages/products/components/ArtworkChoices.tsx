/** 仅供本机演示的选图面板。图片来自构建时显式打包的文件，输入内容永远不能生成网络地址。 */
import { useState } from 'react'
import { CheckCircle, ImageOff } from 'lucide-react'
import type { SampleArtworkKey } from '../artwork'
import { sampleArtworkNames } from '../artworkNames'
import { productCopy as copy } from '../copy'

const pictures = import.meta.glob<string>('../artwork/*.jpg', { eager: true, import: 'default' })

/** 类目决定选图范围，选中值由表单持有，点击只同步本地字段。 */
interface ArtworkChoicesProps {
  choices: readonly SampleArtworkKey[]
  selected: string
  onChange: (key: string) => void
}

/** 键盘与鼠标使用同一按钮。缩略图失败时保留中文名称与失败提示，原始编号只交给上层表单。 */
export default function ArtworkChoices({ choices, selected, onChange }: ArtworkChoicesProps) {
  const [failed, setFailed] = useState<string[]>([])
  return <div role="group" aria-label={copy.preview} className="product-artwork">
    {choices.map(key => {
      const src = pictures['../artwork/' + key + '.jpg']
      const chosen = selected === key
      return <button key={key} type="button" aria-pressed={chosen} onClick={() => onChange(key)}>
        {src && !failed.includes(key)
          ? <img src={src} alt="" loading="lazy" decoding="async" onError={() => setFailed(list => [...list, key])} />
          : <ImageOff aria-label={copy.previewError} />}
        <span>{chosen && <CheckCircle aria-hidden />}{sampleArtworkNames[key]}</span>
      </button>
    })}
  </div>
}
