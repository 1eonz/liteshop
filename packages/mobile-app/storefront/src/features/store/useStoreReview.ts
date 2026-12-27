/** 当前页面的只读复核。首访、恢复、重试、微信下拉与定时检查共用一次门店读取。 */
import { useEffect, useRef, useState } from 'react';
import { useDidHide, useDidShow } from '@tarojs/taro';
import { useQuery } from '@tanstack/react-query';
import { effectiveAccess, expireCredentials, sameAccess, syncStoreAccess, useBuyer } from '../../store/session';
import { refreshPageReads, waitForPageReads } from '../../api/query';
import { storeService } from '../../services/store';
import { createRefreshCycle } from '../../platform/refreshCycle';

/** 仅在当前页面保持可见时复核。系统切后台可能暂停计时，因此回到前台还要独立核对。 */
const CHECK_INTERVAL_MS = 30000;

/** 店铺与本次访问都通过后才允许恢复页面查询。普通定时复核保留当前表单、焦点和规格。 */
export function useStoreReview() {
  const { shop, access, scope } = useBuyer();
  const [visible, setVisible] = useState(true);
  const [confirmedShop, setConfirmedShop] = useState<string>();
  const [revealed, setRevealed] = useState(false);
  const [cycle] = useState(createRefreshCycle);
  const details = useQuery({
    queryKey: ['shop', shop],
    // 只有下方统一入口可以开启复核。恢复时不能让 enabled、定时器与原生下拉各自触发一轮。
    enabled: false,
    queryFn: ({ signal }) => storeService.load(signal).then((result) => {
      // 新公示进入缓存前先切换授权范围，防止旧声明与新营业条件在同一帧出现。
      syncStoreAccess(result);
      return result;
    }),
  });
  const store = details.data?.code === shop ? effectiveAccess(details.data) : undefined;
  const readable = visible && confirmedShop === shop && details.isSuccess
    && Boolean(store && access && sameAccess(access, store));

  /** 同一可见期只合并同一轮。首次进入、断网恢复和范围变化会自动启用新查询，避免手动重复读取。 */
  function refresh(finish?: () => void) {
    if (!visible) {
      finish?.();
      return;
    }
    void cycle.run(async () => {
      expireCredentials();
      const result = await details.refetch({ cancelRefetch: false });
      return result.isSuccess && result.data.code === shop && useBuyer.getState().shop === shop;
    }, async () => {
      setConfirmedShop(shop);
      if (readable && scope === useBuyer.getState().scope) await refreshPageReads(scope);
    }, finish);
  }

  // 计时器只跟随页面、店铺变化。读取最新闭包，避免每次输入或身份更新都重新开始计时。
  const latest = useRef(refresh);
  latest.current = refresh;
  useEffect(() => {
    if (!visible) return;
    latest.current();
    const timer = setInterval(() => latest.current(), CHECK_INTERVAL_MS);
    return () => {
      clearInterval(timer);
      cycle.stop();
    };
  }, [cycle, shop, visible]);

  useEffect(() => {
    if (!readable) {
      setRevealed(false);
      return;
    }
    if (revealed) return;
    // 子页面先按 enabled 启动本轮只读请求。显式等待完成后才解除遮挡，避免门店已恢复而商品仍旧。
    let current = true;
    void waitForPageReads(scope).then(() => {
      if (current) setRevealed(true);
    });
    return () => { current = false; };
  }, [readable, revealed, scope]);

  useDidHide(() => {
    cycle.stop();
    setConfirmedShop(undefined);
    setVisible(false);
  });
  useDidShow(() => {
    expireCredentials();
    setVisible(true);
  });

  return { visible, readable, revealed: readable && revealed, store, error: details.error, refresh };
}
