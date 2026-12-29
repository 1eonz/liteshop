/** 本店广告只从日用图库选择。上传、归档及商品绑定仍通过商品管理进行。 */
import { createContext, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { ArtworkResponse } from '@liteshop/shared-types'
import Button from '../../../../components/Button'
import Dialog from '../../../../components/Dialog'
import LoadBoundary from '../../../../components/LoadBoundary'
import { common } from '../../../../i18n/common'
import { artworkService } from '../../../../services/artworks'
import { previewSource } from '../../../../features/artworks/preview'
import { editorCopy as copy } from '../copy'

// 只分发编辑会话内的有效日用图，布局历史不携带图片正文。
export const StudioImages = createContext<readonly ArtworkResponse[]>([])

/** 选择器只提交已校验的单张图片，具体插入位置和替换对象由编辑会话持有。 */
interface ArtworkPickerProps {
  shopCode: string
  onChoose: (item: ArtworkResponse) => void
  onClose: () => void
}

/** 与商品图库共享同店查询键，关闭时不保留分页。切店后整个编辑器卸载。 */
export default function ArtworkPicker({ shopCode, onChoose, onClose }: ArtworkPickerProps) {
  const [page, setPage] = useState(1)
  const gallery = useQuery({
    queryKey: ['artworks', shopCode, 'DAILY', page],
    queryFn: () => artworkService.list('DAILY', page),
  })
  return <Dialog title={copy.chooseArtwork} onClose={onClose}>
    <p>{copy.galleryHelp}</p>
    <LoadBoundary query={gallery}>{data => <>
      {!data.list.length && <p className="muted">{copy.noArtwork}</p>}
      <div className="studio-images">
        {data.list.map((item, index) => {
          const src = item.department === 'DAILY' && previewSource(item.imageKey, item.imageData)
          return src && <button key={item.imageKey} type="button" disabled={gallery.isFetching}
            onClick={() => onChoose(item)}><img src={src} alt={copy.image + ' ' + (index + 1)} /></button>
        })}
      </div>
      {(page > 1 || data.total > data.size) && <div className="pager">
        <Button disabled={gallery.isFetching || page === 1} onClick={() => setPage(page - 1)}>{common.previous}</Button>
        <span>{common.page(page, Math.max(page, Math.ceil(data.total / data.size)))}</span>
        <Button disabled={gallery.isFetching || page * data.size >= data.total}
          onClick={() => setPage(page + 1)}>{common.next}</Button>
      </div>}
    </>}</LoadBoundary>
    <div className="actions"><Button onClick={onClose}>{copy.cancel}</Button></div>
  </Dialog>
}
