/** 仅内存持有的运营身份，与买家身份及旧版后台完全隔离。 */
import { create } from 'zustand'
import type { SessionResponse } from '@liteshop/shared-types'
import type { common } from '../../i18n/common'

/** 门店选项由演示入口明确选择，核准范围另由门店接口裁定。 */
export type ShopCode = keyof typeof common.shopNames

/** 每次登录生成独立的取消信号，退出瞬间停止该账号未完成的请求。 */
export interface Operator {
  shop: ShopCode
  username: string
  session: SessionResponse
  controller: AbortController
}

/** 登录前只保留公开的门店选项和提示，切店后不预选原门店。 */
interface SessionState {
  /** 最近一次注销的请求标识，只用于区分迟到的注销反馈。 */
  signOutId: string | null
  operator: Operator | null
  shop: ShopCode | ''
  notice: keyof typeof common.session | null
  enter: (operator: Operator) => void
  leave: (operator: Operator, reason: 'expired' | 'switched' | 'signedOut', signOutId?: string) => void
}

/** 使用对象身份抵御旧请求晚到的 401，避免退出后误清新会话。 */
export const useSession = create<SessionState>((set, get) => ({
  operator: null,
  signOutId: null,
  shop: '',
  notice: null,
  /** 身份切换时清理上次注销标识，后到的注销失败不再提示。 */
  enter: operator => set({ operator, shop: operator.shop, notice: null, signOutId: null }),
  /** 先中止旧请求，再撤下身份和表单。 */
  leave: (operator, reason, signOutId) => {
    if (get().operator !== operator) return
    operator.controller.abort()
    set({ operator: null, shop: reason === 'switched' ? '' : operator.shop, notice: reason, signOutId: signOutId ?? null })
  },
}))
