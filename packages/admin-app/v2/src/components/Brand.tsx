/** 所有门店共用运营产品标识，门店名称另从当前身份呈现。 */
import { common } from '../i18n/common'

/** 采用本地折叶图形，颜色随共享交互色切换。 */
export default function Brand() {
  return (
    <div className="brand">
      <svg aria-hidden viewBox="0 0 40 40" fill="currentColor">
        <path d="M3 4h10a6 6 0 0 1 6 6v15L3 13ZM3 18l16 12V37H9a6 6 0 0 1-6-6ZM23 25V13C23 6 30 3 37 3v9c0 6-8 10-14 13ZM23 37v-7l14-10v7c0 7-6 10-14 10Z" />
      </svg>
      <span>{common.brand}</span>
    </div>
  )
}
