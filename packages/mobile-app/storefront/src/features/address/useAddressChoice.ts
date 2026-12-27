/** 地址簿与结算共享一次原生选址。父级按同一等待状态暂停保存、报价和地址切换。 */
import { useLayoutEffect, useRef, useState } from 'react';
import type { Address } from '@liteshop/shared-types';
import { chooseDeliveryAddress, supportsWeChat } from '../../platform/capabilities';
import { useBuyer } from '../../store/session';
import { addressError } from './model';

// 与微信收货组件相同，宿主长时间不回报则结束本次等待，买家仍可手填或主动再选。
const ADDRESS_WAIT_MS = 120000;

/** 草稿由调用页受控。只有同一买家、同一份草稿收到格式完整的地址才调用一次 onChange。 */
export function useAddressChoice(value: Address | undefined, disabled: boolean) {
  const scope = useBuyer((state) => state.scope);
  const pending = useRef<() => void>();
  const [choosing, setChoosing] = useState(false);
  const [failed, setFailed] = useState(false);

  /** 仅由微信地址按钮触发。同步锁拦截同一帧的连点，拒绝授权、取消和异常都不自动重试。 */
  function choose(onChange: (address: Address) => void) {
    if (!supportsWeChat || !value || disabled || pending.current || scope !== useBuyer.getState().scope) return;

    /** 释放本轮定时器。调用方撤销草稿后，即使宿主再回传也不能操作新的表单。 */
    function stop() {
      clearTimeout(timer);
      pending.current = undefined;
    }

    /** 先核对本轮归属，再整份校验。禁止截断过长的门牌号或把旧地址的字段补进新地址。 */
    function finish(next?: Address) {
      if (pending.current !== stop || scope !== useBuyer.getState().scope) return;
      stop();
      setChoosing(false);
      if (!next || addressError(next)) {
        setFailed(true);
        return;
      }
      onChange(next);
    }

    const timer = setTimeout(() => finish(), ADDRESS_WAIT_MS);
    pending.current = stop;
    setChoosing(true);
    setFailed(false);
    void chooseDeliveryAddress().then(finish, () => finish());
  }

  // 取消编辑、替换草稿、提交或切换买家时同步撤销上一轮。打开微信选择器本身会隐藏页面，不据此取消。
  useLayoutEffect(() => {
    setChoosing(false);
    setFailed(false);
    return () => pending.current?.();
  }, [value, disabled, scope]);

  return { choosing, failed, choose };
}
