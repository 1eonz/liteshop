/** 封装原生按钮语义，保留禁用、忙碌和按压反馈，不在控件层调用登录、支付或接口。 */
import type { ReactNode } from 'react';
import ActionControl from '../platform/ActionControl';

/** 外层控制触发条件，控件只接收展示与交互语义。 */
interface ShopButtonProps {
  children: ReactNode;
  onClick: () => void;
  variant?: 'solid' | 'plain' | 'soft' | 'danger';
  label?: string;
  /** 切换按钮用 mixed 表达部分勾选，普通操作按钮不声明选中状态。 */
  pressed?: boolean | 'mixed';
  className?: string;
  disabled?: boolean;
  loading?: boolean;
}

/** 默认是主操作按钮。外层持有业务状态和防抖，忙碌时这里再阻止平台重复派发。 */
export default function ShopButton({
  children, onClick, variant = 'solid', className = '', disabled, loading, label, pressed,
}: ShopButtonProps) {
  const blocked = Boolean(disabled || loading);
  const style = {
    solid: 'shop-button shop-button--solid',
    plain: 'shop-button shop-button--plain',
    soft: 'shop-button shop-button--soft',
    danger: 'shop-button shop-button--danger',
  }[variant];
  return (
    <ActionControl
      aria-label={label}
      aria-pressed={pressed}
      className={style + (blocked ? ' shop-button--blocked ' : ' ') + className}
      disabled={blocked}
      loading={loading}
      onClick={blocked ? undefined : onClick}
    >
      {children}
    </ActionControl>
  );
}
