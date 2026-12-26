/** H5 的 Taro 输入框未把 aria-label 传入内层控件。使用原生录入元素对齐名称、键盘与触摸区域。 */
import type { FieldControlProps } from './FieldControl';
import './controls.h5.css';

/** 手机号按数字键盘的字符串输入处理，避免 number 的科学记数和长度限制失效。 */
export default function FieldControl({ kind, limit, label, onChange, ...props }: FieldControlProps) {
  const attributes = { ...props, 'aria-label': label, maxLength: limit, autoComplete: 'off' };
  if (kind === 'message') {
    return <textarea {...attributes} onChange={(event) => onChange(event.currentTarget.value)} />;
  }
  return (
    <input
      {...attributes}
      type={kind === 'phone' ? 'tel' : 'text'}
      inputMode={kind === 'phone' ? 'numeric' : 'text'}
      enterKeyHint={kind === 'search' ? 'search' : 'done'}
      onChange={(event) => onChange(event.currentTarget.value)}
    />
  );
}
