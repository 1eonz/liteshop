/** 所有业务写入统一通过该 Hook。第一击立即执行，在下一次渲染前同步加锁，避免连点竞态。 */
import { useEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { resolveIntent, type Intent } from '../api/intent';
import { errorText } from '../api/protocol';
import { newId } from '../platform/identifier';
import { useBuyer } from '../store/session';

/** 一次异步动作包含类型化参数和同一意图的 UUID。delayMs 是前后两次独立操作的最小间隔。 */
export function useDebounceAction<Input, Result>(
  action: (input: Input, requestId: string) => Promise<Result>,
  delayMs = 1000,
) {
  const lock = useRef(false);
  const last = useRef(0);
  const pending = useRef<Intent>();
  const mounted = useRef(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const mutation = useMutation({
    retry: 0,
    mutationFn: ({ input, id }: { input: Input; id: string }) => action(input, id),
  });

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      pending.current = undefined;
    };
  }, []);

  /** 成功才释放重试标识。旧账号的异步回调不应跳转、显示资料或自动重放。 */
  async function run(input: Input): Promise<Result | undefined> {
    if (lock.current || Date.now() - last.current < delayMs) return;
    const scope = useBuyer.getState().scope;
    lock.current = true;
    last.current = Date.now();
    setBusy(true);
    setError('');
    try {
      const next = await resolveIntent(pending.current, scope, input, newId);
      if (!mounted.current || useBuyer.getState().scope !== scope) return;
      pending.current = next;
      const result = await mutation.mutateAsync({ input, id: next.id });
      if (!mounted.current || useBuyer.getState().scope !== scope) return;
      pending.current = undefined;
      return result;
    } catch (reason) {
      if (mounted.current && useBuyer.getState().scope === scope) setError(errorText(reason));
    } finally {
      lock.current = false;
      if (mounted.current) {
        mutation.reset();
        setBusy(false);
      }
    }
  }

  return { run, busy, error, clearError: () => setError('') };
}
