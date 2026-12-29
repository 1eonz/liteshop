/** 仅对当前店铺加载装修草稿。显式切页或重新读取后重建历史，保存成功保留原会话。 */
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { ArtworkResponse, StoreLayout } from '@liteshop/shared-types'
import Dialog from '../../../components/Dialog'
import LoadBoundary from '../../../components/LoadBoundary'
import { storePagesService } from '../../../services/storePages'
import { copy } from '../copy'
import EditorSession from './EditorSession'
import './editor.css'
import './sample.css'

/** 门店名供预览展示，门店编码只用于隔离内存查询，不参与文件导出与接口授权。 */
interface StoreEditorProps {
  shop: string
  shopCode: string
  onClose: () => void
}

/** 只有主动刷新才能替换页面基准，恢复网络时不得将新版本与旧草稿混合。 */
export default function StoreEditor({ shop, shopCode, onClose }: StoreEditorProps) {
  const queryKey = ['storePages', shopCode]
  const query = useQuery({ queryKey, queryFn: storePagesService.read, refetchOnReconnect: false })
  const [session, setSession] = useState<{ key: number; pageId?: number; deleted?: boolean; seed?: StoreLayout }>()
  const data = query.data
  // 选图仅保存在本次门店编辑器，创建副本时复用；成功保存的快照也可提供示意图。
  const [pictures, setPictures] = useState<ArtworkResponse[]>([])
  if (!data) return <Dialog title={copy.editor + ' · ' + shop} onClose={onClose}>
    <LoadBoundary query={query}>{() => null}</LoadBoundary>
  </Dialog>

  /** 空编号表示新建，不能退回默认首页。删除后将反馈交给新会话。 */
  function switchPage(pageId?: number, deleted = false, seed?: StoreLayout) {
    setSession(previous => ({ key: (previous?.key ?? 0) + 1, pageId, deleted, seed }))
  }

  /** 读取失败仍保留旧画布和导出入口。当前页已删除时，优先打开本店生效的首页方案。 */
  function reload(pageId?: number) {
    void query.refetch().then(result => {
      if (!result.isSuccess) return
      const next = result.data
      const selected = next.pages.find(page => page.pageId === pageId)
      switchPage(selected?.pageId ?? next.published?.pageId ?? next.pages[0]?.pageId)
    })
  }

  return <EditorSession key={session?.key ?? 0} queryKey={queryKey} data={data} shop={shop}
    shopCode={shopCode} images={[...pictures, ...data.published?.artworks ?? [], ...data.previous?.artworks ?? []]}
    onImage={item => setPictures(previous => [item, ...previous.filter(image => image.imageKey !== item.imageKey)].slice(0, 60))}
    initialPageId={session ? session.pageId : data.published?.pageId ?? data.pages[0]?.pageId}
    deleted={!!session?.deleted} reloading={query.isFetching} reloadError={query.error}
    seed={session?.seed} onSwitch={switchPage} onReload={reload} onClose={onClose} />
}
