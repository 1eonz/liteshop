/** 运营台统一写入入口，覆盖键盘提交、按钮连点及未决结果的手动重试。 */
import { useEffect, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { nextIntent, outcomeUnknown } from './writeIntent'
import type { WriteIntent } from './writeIntent'

/** 冷却时间以毫秒计。成功和失败回调仅在当前界面仍挂载时执行。 */
interface ActionOptions<Input, Result> {
  perform: (input: Input, requestId: string) => Promise<Result>
  onSuccess: (result: Result) => void
  onError?: (error: Error) => void
  cooldownMs?: number
}

/** 先同步上锁再派发请求，服务端拒绝后可修正内容重新提交，未知结果不自动重试。 */
export default function useDebounceAction<Input, Result>(options: ActionOptions<Input, Result>) {
  const { perform, onSuccess, onError, cooldownMs = 1000 } = options
  const intent = useRef<WriteIntent>()
  const locked = useRef(false)
  const timer = useRef<number>()
  const [cooling, setCooling] = useState(false)

  const mutation = useMutation({
    mutationFn: ({ input, id }: { input: Input, id: string }) => perform(input, id),
    retry: 0,
    gcTime: 0,
    networkMode: 'always',
  })

  /** 从首次操作开始计时，慢请求完成前保持禁用；快速响应也不会产生第二次点击。 */
  function run(input: Input) {
    if (locked.current) return
    const current = nextIntent(intent.current, input)
    intent.current = current
    locked.current = true
    setCooling(true)
    const startedAt = performance.now()

    mutation.mutate({ input, id: current.id }, {
      onSuccess: result => {
        intent.current = undefined
        onSuccess(result)
      },
      onError: error => {
        if (!outcomeUnknown(error)) intent.current = undefined
        onError?.(error)
      },
      onSettled: () => {
        const remaining = Math.max(0, cooldownMs - (performance.now() - startedAt))
        timer.current = window.setTimeout(() => {
          locked.current = false
          setCooling(false)
        }, remaining)
      },
    })
  }

  /** 主动切店或放弃当前草稿时同步释放旧意图，避免未决登录口令随新表单存留。 */
  function reset() {
    if (mutation.isPending) return
    intent.current = undefined
    mutation.reset()
  }

  // 离开表单时释放正文指纹、计时器与闭包，跨店不会继承上一个请求号。
  useEffect(() => () => {
    window.clearTimeout(timer.current)
    intent.current = undefined
  }, [])

  return {
    run, pending: mutation.isPending, disabled: mutation.isPending || cooling,
    error: mutation.error, reset,
  }
}
