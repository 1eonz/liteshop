/** 自研按钮仅封装语义与忙碌态，不接触业务权限、请求或会话。 */
import type { ButtonHTMLAttributes } from 'react'
import { LoaderCircle } from 'lucide-react'

/** 默认不触发表单提交，重要写入必须由调用方显式声明 submit。 */
interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'quiet' | 'text' | 'danger' | 'outline-danger'
  busy?: boolean
}

/** 采用原生禁用语义覆盖点击和键盘，忙碌图标由同一状态驱动。 */
export default function Button(props: ButtonProps) {
  const { variant = 'quiet', type = 'button', busy, disabled, className = '', children, ...rest } = props
  return (
    <button type={type} className={'button ' + className} data-variant={variant}
      aria-busy={busy || undefined} disabled={disabled || busy} {...rest}>
      {busy && <LoaderCircle className="spin" aria-hidden />}
      {children}
    </button>
  )
}
