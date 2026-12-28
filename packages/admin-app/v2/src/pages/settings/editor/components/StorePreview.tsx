/** 运营人员只预览布局及准入提示，不请求真实私密内容，也不把示意身份写入买家会话。 */
import { useState } from 'react'
import type { StoreLayout } from '@liteshop/shared-types'
import Button from '../../../../components/Button'
import Dialog from '../../../../components/Dialog'
import { editorCopy as copy } from '../copy'
import StoreSample, { FixedShopArea } from './StoreSample'

/** 预览只读本次画布，版本为进入预览时的门店装修版本。 */
interface StorePreviewProps {
  shop: string
  revision: number
  blocks: StoreLayout
  onClose: () => void
}

/** 三种访客身份仅改变提示，固定区域始终保留，预览不发出购买或发布请求。 */
export default function StorePreview({ shop, revision, blocks, onClose }: StorePreviewProps) {
  const [mode, setMode] = useState<keyof typeof copy.audience>('public')
  return <Dialog title={copy.previewTitle} onClose={onClose}>
    <p className="muted">{copy.version} {revision} · {copy.previewHelp}</p>
    <div className="row" role="group" aria-label={copy.previewMode}>
      {(['public', 'limited', 'granted'] as const).map(item => <Button key={item} aria-pressed={item === mode}
        variant={item === mode ? 'primary' : 'quiet'} onClick={() => setMode(item)}>{copy.audience[item]}</Button>)}
    </div>
    <div className="studio-phone">
      <FixedShopArea shop={shop} />
      <p className="studio-message accent" role="status">{copy.scopeHint[mode]}</p>
      {blocks.map(block => <div key={block.id} className="studio-block" data-preset={block.preset}>
        <StoreSample block={block} preview />
      </div>)}
    </div>
    <p className="muted">{copy.fixed}</p>
  </Dialog>
}
