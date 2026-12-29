/** 请求状态、提示与原生操作区的基础展示。控件只报告用户意图，不决定资格。 */
import { Text, View } from '@tarojs/components';
import type { ReactNode } from 'react';
import { feedback } from '../words/feedback';
import ShopButton from './ShopButton';

/** 错误原因及可选恢复入口，未出现错误时不占据空间。 */
interface NoticeProps {
  text?: string;
  onRetry?: () => void;
  /** 主动刷新与错误重试共用请求时，两处都要阻止重复发起。 */
  retrying?: boolean;
  positive?: boolean;
}

/** 操作失败保留可见文字，买家不依赖临时弹出的 Toast 判断结果。 */
export function Notice({ text, onRetry, retrying, positive }: NoticeProps) {
  if (!text) return null;
  return (
    <View className={positive ? 'shop-notice shop-notice--ok' : 'shop-notice'} aria-live="polite">
      <Text>{text}</Text>
      {onRetry && <ShopButton variant="plain" loading={retrying} onClick={onRetry}>{feedback.retry}</ShopButton>}
    </View>
  );
}

/** 空数据或加载中使用不带虚构商品信息的占位区域。 */
export function Waiting() {
  return (
    <View className="shop-waiting" aria-live="polite">
      <Text>{feedback.loading}</Text>
      <View className="shop-waiting__bar" />
      <View className="shop-waiting__bar shop-waiting__bar--short" />
    </View>
  );
}

/** 多步表单和交易页的按钮区随内容换行，避免挡住正文和系统底部手势区域。 */
interface ActionBarProps {
  children: ReactNode;
  tab?: boolean;
}

/** tab 页安全区由系统处理，非 tab 页只补一次环境安全区。 */
export function ActionBar({ children, tab }: ActionBarProps) {
  return <View className={tab ? 'shop-bar' : 'shop-bar shop-bar--safe'}>{children}</View>;
}

/** 受控多选项，关联文本和状态可同时点击，不使用伪造的 div 点击区域。 */
interface ChoiceProps {
  checked: boolean;
  disabled?: boolean;
  children: ReactNode;
  onChange: (checked: boolean) => void;
}

/** 使用文字提示选中状态，不以颜色作为唯一反馈。 */
export function Choice({ checked, disabled, onChange, children }: ChoiceProps) {
  return (
    <ShopButton
      variant="plain"
      className="shop-choice"
      disabled={disabled}
      pressed={checked}
      onClick={() => onChange(!checked)}
    >
      <Text className={checked ? 'shop-choice__mark shop-choice__mark--checked' : 'shop-choice__mark'}>
        {checked ? feedback.selected : feedback.select}
      </Text>
      <Text>{children}</Text>
    </ShopButton>
  );
}
