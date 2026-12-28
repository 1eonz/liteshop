/** 商品草稿的独立图库窗口。关闭后释放文件、上传内容、请求意图和分页，草稿只保留选中的规范图。 */
import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { ArtworkResponse, Department } from '@liteshop/shared-types'
import Button from '../../../components/Button'
import Dialog from '../../../components/Dialog'
import LoadBoundary from '../../../components/LoadBoundary'
import Notice from '../../../components/Notice'
import useDebounceAction from '../../../hooks/useDebounceAction'
import { common } from '../../../i18n/common'
import { departmentName } from '../../../i18n/status'
import { artworkService } from '../../../services/artworks'
import { currentArtwork, previewSource } from '../artwork'
import { productCopy as copy } from '../copy'
import { prepareArtwork } from '../imageFile'
import ArtworkPreview from './ArtworkPreview'

/** 传入当前类目和已有商品引用，停用草稿刚选择的上传图时同步清除草稿引用。 */
interface ArtworkGalleryProps {
  shop: string
  department: Department
  selected: string
  referenced?: string
  onClose: () => void
  onChoose: (item: ArtworkResponse) => void
  onArchive: (key: string) => void
}

/** 只在有编辑权限的商品窗口中挂载。写入和原图解码期间禁用重复操作。 */
export default function ArtworkGallery(props: ArtworkGalleryProps) {
  const { shop, department, selected, referenced, onClose, onChoose, onArchive } = props
  const [page, setPage] = useState(1)
  const [reading, setReading] = useState(false)
  const [warning, setWarning] = useState('')
  const [removing, setRemoving] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  const pendingRead = useRef<File>()
  const gallery = useQuery({
    queryKey: ['artworks', shop, department, page],
    queryFn: () => artworkService.list(department, page),
  })
  const upload = useDebounceAction({
    perform: artworkService.upload,
    onSuccess: (item) => {
      if (
        !currentArtwork(shop, department, { shop, item }) ||
        !previewSource(item.imageKey, item.imageData)
      ) {
        setWarning(common.invalid)
        return
      }
      onChoose(item)
    },
  })
  const archive = useDebounceAction({
    perform: artworkService.archive,
    onSuccess: () => {
      onArchive(removing)
      setRemoving('')
      if (page > 1 && gallery.data?.list.length === 1) setPage(page - 1)
      else void gallery.refetch()
    },
  })
  const locked = reading || upload.pending || archive.pending

  /** 仅在用户确认后读取文件。退出或切店时旧的解码回调不能在新会话里发起上传。 */
  function sendFile() {
    const file = fileInput.current?.files?.[0]
    if (!file) return setWarning(copy.invalidFile)
    if (locked || upload.disabled || pendingRead.current) return
    pendingRead.current = file
    setWarning('')
    setReading(true)
    prepareArtwork(file, department)
      .then((body) => {
        if (pendingRead.current !== file) return
        if (body) upload.run(body)
        else setWarning(copy.invalidFile)
      })
      .catch(() => {
        if (pendingRead.current === file) setWarning(copy.invalidFile)
      })
      .finally(() => {
        if (pendingRead.current !== file) return
        pendingRead.current = undefined
        setReading(false)
      })
  }

  // 即使解码器晚于弹窗销毁才完成，也不保留旧文件引用。
  useEffect(
    () => () => {
      pendingRead.current = undefined
    },
    [],
  )

  return (
    <Dialog title={copy.gallery} wide onClose={onClose} locked={locked}>
      <fieldset className="stack" disabled={locked}>
        <label className="field">
          {departmentName[department]} · {copy.file}
          <input
            type="file"
            accept="image/jpeg,image/png"
            ref={fileInput}
            aria-describedby="artwork-file-note"
            onChange={() => {
              setWarning('')
              upload.reset()
            }}
          />
        </label>
        <p className="hint" id="artwork-file-note">
          {copy.fileHint}
        </p>
        <Notice tone="risk" error={upload.error}>
          {warning}
        </Notice>
        <div className="actions">
          <Button disabled={gallery.isFetching} onClick={() => void gallery.refetch()}>
            {common.refresh}
          </Button>
          <Button
            variant="primary"
            disabled={upload.disabled}
            busy={reading || upload.pending}
            onClick={sendFile}
          >
            {copy.upload}
          </Button>
        </div>
        <LoadBoundary query={gallery}>
          {(data) => (
            <>
              {!data.list.length && (
                <p className="muted">{data.total ? common.overflow : copy.noUploads}</p>
              )}
              <div className="artwork-gallery">
                {data.list.map((item) => {
                  const { imageKey, imageData } = item
                  if (!currentArtwork(shop, department, { shop, item })) return null
                  return (
                    <div className="stack" key={imageKey}>
                      <ArtworkPreview imageKey={imageKey} imageData={imageData} />
                      <span className="hint">{imageKey}</span>
                      <div className="row">
                        <Button
                          disabled={gallery.isFetching || !previewSource(imageKey, imageData)}
                          aria-pressed={selected === imageKey}
                          onClick={() => onChoose(item)}
                        >
                          {copy.choose}
                        </Button>
                        <Button
                          variant="text"
                          disabled={gallery.isFetching || referenced === imageKey}
                          onClick={() => {
                            archive.reset()
                            setRemoving(imageKey)
                          }}
                        >
                          {copy.disable}
                        </Button>
                      </div>
                    </div>
                  )
                })}
              </div>
              {data.total > 0 && (
                <nav className="pager" aria-label={common.pages}>
                  <Button
                    disabled={page <= 1 || gallery.isFetching}
                    onClick={() => setPage(page - 1)}
                  >
                    {common.previous}
                  </Button>
                  <span>{common.page(page, Math.ceil(data.total / data.size))}</span>
                  <Button
                    disabled={page * data.size >= data.total || gallery.isFetching}
                    onClick={() => setPage(page + 1)}
                  >
                    {common.next}
                  </Button>
                </nav>
              )}
            </>
          )}
        </LoadBoundary>
      </fieldset>
      {removing && (
        <Dialog title={copy.disable} onClose={() => setRemoving('')} locked={archive.pending}>
          <p>{removing}</p>
          <Notice tone="risk" error={archive.error}>
            {copy.disableHint}
          </Notice>
          <div className="actions">
            <Button disabled={archive.pending} onClick={() => setRemoving('')}>
              {common.cancel}
            </Button>
            <Button
              variant="danger"
              disabled={archive.disabled}
              busy={archive.pending}
              onClick={() => archive.run(removing)}
            >
              {copy.disableConfirm}
            </Button>
          </div>
        </Dialog>
      )}
    </Dialog>
  )
}
