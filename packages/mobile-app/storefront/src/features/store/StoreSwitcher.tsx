/** 只提供构建核准的同主体门店。正常个人页和门店加载失败页共用确认、取消与退出逻辑。 */
import { useState } from 'react';
import { Text, View } from '@tarojs/components';
import ShopButton from '../../components/ShopButton';
import { feedback } from '../../words/feedback';
import { storeWords } from '../../words/store';

/** 切换和退登共享调用方的操作锁。当前店号来自会话，菜单中的名称只用于辨认目标门店。 */
interface StoreSwitcherProps {
  current: string;
  busy: boolean;
  onConfirm: (shop: string) => void;
}

/** 确认前不更改授权、选择或页面栈，取消可继续办理原店业务。 */
export default function StoreSwitcher({ current, busy, onConfirm }: StoreSwitcherProps) {
  const [pending, setPending] = useState('');
  if (__PUBLIC_BROWSE_ONLY__ || __APPROVED_SHOPS__.length < 2) return null;
  const alternatives = __APPROVED_SHOPS__.filter(({ code }) => code !== current);
  const next = alternatives.find(({ code }) => pending === code);
  return (
    <View className="shop-stack store-switcher">
      <Text className="shop-note">{storeWords.switchHint}</Text>
      {next ? (
        <>
          <Text className="shop-subtitle">{storeWords.change} · {next.name}</Text>
          <View className="shop-actions">
            <ShopButton variant="plain" disabled={busy} onClick={() => setPending('')}>{feedback.cancel}</ShopButton>
            <ShopButton loading={busy} onClick={() => onConfirm(next.code)}>{storeWords.confirmChange}</ShopButton>
          </View>
        </>
      ) : alternatives.map(({ code, name }) => (
        <ShopButton key={code} variant="plain" disabled={busy} onClick={() => setPending(code)}>
          {storeWords.change} · {name}
        </ShopButton>
      ))}
    </View>
  );
}
