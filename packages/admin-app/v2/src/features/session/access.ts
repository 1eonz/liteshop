/** 经服务端核验的身份由工作区统一下发，页面不得从路由、用户名或岗位推算权限。 */
import { createContext, useContext } from 'react'
import type { AccessResponse, Permission } from '@liteshop/shared-types'

export const AccessContext = createContext<AccessResponse | null>(null)

/** 授权尚未返回或离开工作区时一概不可操作。 */
export function usePermission(permission: Permission) {
  return useContext(AccessContext)?.permissions.includes(permission) ?? false
}
