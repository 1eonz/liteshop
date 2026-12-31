/** 登录与有条件的专区声明。两种授权分开触发，买家可随时取消并继续浏览。 */
import { useEffect, useRef } from 'react';
import { View, Text } from '@tarojs/components';
import type { SessionCreate, ShopResponse } from '@liteshop/shared-types';
import { useDebounceAction } from '../../hooks/useDebounceAction';
import { canLogin, loginInput } from '../../platform/identity';
import { storeService } from '../../services/store';
import { changePass, signIn, useBuyer } from '../../store/session';
import { StoreError } from '../../api/protocol';
import { feedback } from '../../words/feedback';
import { storeWords } from '../../words/store';
import { messages } from '../../i18n';
import { Notice } from '../../components/Feedback';
import ShopButton from '../../components/ShopButton';
import { switchSection } from '../../navigation';

/** 调用方可传入就地关闭逻辑，默认继续浏览会切回首页。 */
interface LoginPanelProps {
  shop: ShopResponse;
  onDismiss?: () => void;
  /** 弹层可据此暂停规格编辑，登录成功后仍需独立确认购买。 */
  onBusyChange?: (busy: boolean) => void;
}

/** 只有用户按下登录按钮才获取授权。网络失败后同一意图沿用原临时码，不能换参数重放。 */
export function LoginPanel({ shop, onDismiss, onBusyChange }: LoginPanelProps) {
  const credential = useRef<SessionCreate>();
  const attempt = useRef(0);
  const login = useDebounceAction(async (_: number, id) => {
    const scope = useBuyer.getState().scope;
    credential.current ??= await loginInput(shop.code, shop.paymentMode);
    if (scope !== useBuyer.getState().scope) throw new StoreError(feedback.scopeChanged);
    try {
      const session = await storeService.login(credential.current, id);
      if (session.role !== 'BUYER') throw new StoreError(feedback.loginAgain);
      return session;
    } catch (error) {
      // 明确被拒的微信临时码不能复用，下一次重新授权也要换请求标识。网络结果未知时保留原码。
      if (error instanceof StoreError && error.status >= 400 && error.status < 500) {
        credential.current = undefined;
        attempt.current += 1;
      }
      throw error;
    }
  });

  /** 用户成功登录后只恢复原页面，不能自动加购或付款。 */
  function handleLogin() {
    void login.run(attempt.current).then((session) => {
      if (session) signIn(session);
    });
  }

  useEffect(() => {
    onBusyChange?.(login.busy);
    return () => onBusyChange?.(false);
  }, [login.busy, onBusyChange]);

  return (
    <View className="shop-section">
      <Text className="shop-subtitle">{messages.visitor}</Text>
      <Text className="shop-note">{storeWords.loginPrompt}</Text>
      {onDismiss && <Text className="shop-note">{storeWords.loginHint}</Text>}
      {!canLogin(shop.paymentMode) && <Text className="shop-note">{storeWords.loginUnavailable}</Text>}
      <Notice text={login.error} />
      <View className="shop-actions">
        {canLogin(shop.paymentMode) && (
          <ShopButton loading={login.busy} disabled={login.cooling} onClick={handleLogin}>
            {__LOCAL_SIMULATION__ ? storeWords.demoLogin : storeWords.login}
          </ShopButton>
        )}
        <ShopButton variant="plain" disabled={login.busy} onClick={onDismiss ?? (() => switchSection('home'))}>
          {messages.continue}
        </ShopButton>
      </View>
    </View>
  );
}

/** history 表示访问本人历史，不用于授权新销售；取消时由调用页决定去向。 */
interface AgePanelProps {
  history?: boolean;
  onDismiss: () => void;
}

/** 未确认时只展示中性提示，不读取专区资料。服务器签发短时声明后再触发当前页重新查询。 */
export function AgePanel({ history, onDismiss }: AgePanelProps) {
  const consent = useDebounceAction((_: void, id) => storeService.confirm(id));

  /** 返回声明后原子切换查询代次，避免覆盖新授权。 */
  function handleAccept() {
    void consent.run().then((pass) => {
      if (pass) changePass(pass);
    });
  }

  return (
    <View className="shop-section">
      <Text className="shop-title">{history ? storeWords.privateHistory : storeWords.access}</Text>
      <Text className="shop-note">{history ? storeWords.historyBody : storeWords.privateBody}</Text>
      <Notice text={consent.error} />
      <View className="shop-actions">
        <ShopButton loading={consent.busy} disabled={consent.cooling} onClick={handleAccept}>{storeWords.accept}</ShopButton>
        <ShopButton disabled={consent.busy} variant="plain" onClick={onDismiss}>
          {history ? feedback.cancel : storeWords.decline}
        </ShopButton>
      </View>
    </View>
  );
}
