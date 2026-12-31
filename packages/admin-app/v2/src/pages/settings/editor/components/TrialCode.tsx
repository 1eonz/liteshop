/** 微信体验版预览图按点击取回。每次打开对话框建立独立查询，关闭和撤销时释放。 */
import { useId, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { QrCode } from 'lucide-react'
import type { PreviewResponse } from '@liteshop/shared-types'
import Button from '../../../../components/Button'
import Notice from '../../../../components/Notice'
import { storePagesService } from '../../../../services/storePages'
import { editorCopy as copy } from '../copy'
import { trialImage } from '../trialImage'

/** 获取图片不需要场景码明文，仅使用当前授权编号和绝对过期时间。 */
interface TrialCodeProps {
  preview: Pick<PreviewResponse, 'id' | 'expiresAt'>
}

/** 严禁在挂载、恢复联网或切回前台时自动向渠道申请小程序码。 */
export default function TrialCode({ preview }: TrialCodeProps) {
  const instance = useId()
  const [broken, setBroken] = useState(false)
  const result = useQuery({
    queryKey: ['trialCode', preview.id, instance],
    enabled: false,
    gcTime: 0,
    retry: false,
    queryFn: ({ signal }) => storePagesService.wechatCode(preview.id, signal).then(image => {
      const src = trialImage(image, preview.expiresAt)
      if (!src) throw new Error(copy.trialFailed)
      return src
    }),
  })

  /** 同一次点击只保留一项读取，取图失败不影响使用场景码或立即撤销。 */
  function load() {
    if (result.isFetching || !(Date.parse(preview.expiresAt) > Date.now())) return
    setBroken(false)
    void result.refetch({ cancelRefetch: false })
  }

  if (result.isSuccess && !broken && !result.isFetching) {
    return <figure className="studio-trial">
      <img src={result.data} alt={copy.trialAlt} draggable={false} onError={() => setBroken(true)} />
      <figcaption>{copy.scanTrial}</figcaption>
    </figure>
  }
  return <>
    {(result.isError || broken) && <Notice tone="risk">{copy.trialFailed}</Notice>}
    <Button onClick={load} busy={result.isFetching}><QrCode aria-hidden />{copy.getTrialCode}</Button>
  </>
}
