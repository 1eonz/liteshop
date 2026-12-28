/** 服务岗位主动查看本单凭证、通知和处置。关闭后销毁表单并沿用运营台零保留时间的查询配置。 */
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { CareCreate } from '@liteshop/shared-types'
import Button from '../../components/Button'
import Dialog from '../../components/Dialog'
import LoadBoundary from '../../components/LoadBoundary'
import Notice from '../../components/Notice'
import { common } from '../../i18n/common'
import { careService } from '../../services/care'
import { settingsService } from '../../services/settings'
import { usePermission } from '../session/access'
import CareForm from './CareForm'
import CareHistory from './CareHistory'
import Voucher from './Voucher'
import { careCopy as copy } from './copy'
import { checkedCare, pharmacyAvailable } from './policy'
import './care.css'

/** 服务入口不接收收件资料，只用原单编号、交易号和药品标志。 */
interface CareDialogProps {
  orderId: string
  orderNo: string
  hasOtc: boolean
  onClose: () => void
}

/** 经营配置单独读取，权限不足或药师状态未知时仍可核对本单通知和凭证。 */
export default function CareDialog({ orderId, orderNo, hasOtc, onClose }: CareDialogProps) {
  const client = useQueryClient()
  const [draft, setDraft] = useState<CareCreate>()
  const [saved, setSaved] = useState(false)
  const manager = usePermission('SETTINGS')
  const key = ['order-care', orderId]
  const care = useQuery({
    queryKey: key,
    queryFn: () => careService.get(orderId).then((value) => checkedCare(value, orderId, orderNo)),
    refetchOnReconnect: false,
  })
  const checkPharmacy = manager && hasOtc && !!care.data?.voucher
  const settings = useQuery({
    queryKey: ['settings'],
    queryFn: settingsService.get,
    enabled: checkPharmacy,
    refetchOnWindowFocus: true,
  })
  const pharmacy =
    checkPharmacy && settings.isSuccess && !settings.isFetching && pharmacyAvailable(settings.data)

  /** 清除上次成功回执，当前操作仅在按下最终确认后才写入。 */
  function start(value: CareCreate) {
    setSaved(false)
    setDraft(value)
  }

  /** 主动复核两份快照，未获经营权限时不触发配置请求。 */
  function refresh() {
    setSaved(false)
    void care.refetch()
    if (checkPharmacy) void settings.refetch()
  }

  return (
    <Dialog title={copy.title} wide onClose={onClose}>
      <div className="spread">
        <strong>{orderNo}</strong>
        <Button busy={care.isFetching || settings.isFetching} onClick={refresh}>
          {common.refresh}
        </Button>
      </div>
      {saved && <Notice tone="success">{copy.saved}</Notice>}
      <LoadBoundary query={care}>
        {(detail) => (
          <>
            <Voucher voucher={detail.voucher} />
            {checkPharmacy && (
              <LoadBoundary query={settings}>
                {() =>
                  pharmacy ? (
                    <Button
                      disabled={care.isFetching}
                      onClick={() => start({ kind: 'PHARMACY', note: '' })}
                    >
                      {copy.kind.PHARMACY}
                    </Button>
                  ) : (
                    <p className="hint">{copy.unavailablePharmacy}</p>
                  )
                }
              </LoadBoundary>
            )}
            <CareHistory detail={detail} onStart={start} disabled={care.isFetching} />
            {draft && (
              <CareForm
                initial={draft}
                detail={detail}
                orderNo={orderNo}
                pharmacy={pharmacy}
                onClose={() => setDraft(undefined)}
                onSaved={(value) => {
                  client.setQueryData(key, value)
                  setDraft(undefined)
                  setSaved(true)
                }}
              />
            )}
          </>
        )}
      </LoadBoundary>
    </Dialog>
  )
}
