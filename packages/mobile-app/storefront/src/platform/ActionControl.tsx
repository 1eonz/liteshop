/** 微信默认目标直接使用原生按钮。开放能力由具体业务单独接入，普通按钮不触发登录。 */
import { Button } from '@tarojs/components';
import type { ReactNode } from 'react';

/** 两端最小交互协议，忙碌时外层已经移除点击处理器。 */
export interface ActionControlProps {
  'aria-label'?: string;
  'aria-pressed'?: boolean;
  className: string;
  children: ReactNode;
  disabled: boolean;
  loading?: boolean;
  onClick?: () => void;
}

/** 微信按压反馈由系统 hoverClass 控制，避免在页面层维护触摸计时器。 */
export default function ActionControl({ disabled, ...props }: ActionControlProps) {
  return <Button {...props} hoverClass="shop-button--pressed" disabled={disabled || undefined} />;
}
