/** 未登录时的唯一页面。用户选定门店后才能提交运营凭据。 */
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Eye, EyeOff, ArrowRight, LockKeyhole, Store } from 'lucide-react'
import Brand from '../../components/Brand'
import Button from '../../components/Button'
import Notice from '../../components/Notice'
import { useSession } from '../../features/session/state'
import type { ShopCode } from '../../features/session/state'
import useDebounceAction from '../../hooks/useDebounceAction'
import { common } from '../../i18n/common'
import { sessionService } from '../../services/session'
import StoreIllustration from './components/StoreIllustration'
import { loginCopy as copy, demoLabel, demoNote, shortcuts } from './copy'
import './login.css'

/** 手机入口只调整门店标题和排版，凭据校验和会话范围与桌面一致。 */
interface LoginPageProps {
  mobile: boolean
}

/** 只在提交时读取 FormData，切换门店时卸载旧的账号密码输入，避免误用。 */
export default function LoginPage({ mobile }: LoginPageProps) {
  const { shop: previous, notice, enter } = useSession()
  const [shop, setShop] = useState(previous)
  const [visible, setVisible] = useState(false)
  const [invalid, setInvalid] = useState(false)
  const login = useDebounceAction({ perform: sessionService.login, onSuccess: enter })

  /** 账号去除复制时的空白，口令按原文传输。 */
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const username = String(form.get('username') ?? '').trim()
    const password = String(form.get('password') ?? '')
    if (!/^[a-z0-9-]{1,40}$/.test(shop) || !username || !password) {
      setInvalid(true)
      return
    }
    setInvalid(false)
    login.run({ shop, credentials: { username, password } })
  }

  /** 重新选店后隐藏明文开关与上次失败提示。 */
  function choose(code: ShopCode) {
    login.reset()
    setInvalid(false)
    setVisible(false)
    setShop(code)
  }

  return (
    <main className="login">
      <section className="login-content">
        {/* 门店插图只占桌面页头，手机和桌面始终显示当前入口名称。 */}
        <header className="login-art">
          <div className="row"><Brand /><h1>{mobile ? common.mobile.app : common.app}</h1></div>
          <StoreIllustration />
        </header>
        <form className="login-form" onSubmit={submit} autoComplete="off">
          <header>
            <div className="row"><h2>{copy.title}</h2>{demoLabel && <span className="badge">{demoLabel}</span>}</div>
            <p className="muted">{copy.intro}</p>
          </header>
          {notice && !login.error && <Notice>{common.session[notice]}</Notice>}
          {shortcuts.length > 0 && <fieldset className="shop-choice" disabled={login.pending}>
            <legend>{copy.store}</legend>
            {shortcuts.map(({ code, name }) => (
              <label key={code}>
                <input type="radio" name="shop" value={code} checked={shop === code}
                  onChange={() => choose(code)} />
                <Store aria-hidden />{name}
              </label>
            ))}
          </fieldset>}
          <label className="field">{copy.code}
            <input name="shopCode" required value={shop} maxLength={40} autoCapitalize="none"
              pattern="[a-z0-9\-]+" disabled={login.pending} onChange={event => choose(event.target.value)}
              aria-describedby="shop-hint" />
            <span className="hint" id="shop-hint">{copy.hint}</span>
          </label>
          <div key={shop} className="stack">
            <label className="field">{copy.username}
              <input name="username" required autoComplete="off" disabled={login.pending}
                maxLength={64} placeholder={copy.usernameHint} aria-invalid={invalid || undefined}
                aria-describedby={invalid ? 'login-invalid' : undefined} />
            </label>
            <div className="field">
              <label htmlFor="password">{copy.password}</label>
              <div className="password-field">
                <input id="password" name="password" type={visible ? 'text' : 'password'}
                  required autoComplete="off" disabled={login.pending} maxLength={128}
                  placeholder={copy.passwordHint} />
                <Button variant="text" className="icon-button" aria-label={visible ? copy.hide : copy.show}
                  onClick={() => setVisible(!visible)}>{visible ? <EyeOff aria-hidden /> : <Eye aria-hidden />}</Button>
              </div>
            </div>
          </div>
          {invalid && <Notice tone="risk"><span id="login-invalid">{copy.missing}</span></Notice>}
          <Notice error={login.error} />
          <Button type="submit" variant="primary" disabled={login.disabled} busy={login.pending}>
            {login.pending ? copy.submitting : copy.submit}{!login.pending && <ArrowRight aria-hidden />}
          </Button>
          <p className="login-note"><LockKeyhole aria-hidden />{copy.private}</p>
        </form>
        {demoNote && <p className="caption muted login-demo">{demoNote}</p>}
      </section>
    </main>
  )
}
