/** 微信端只渲染 Taro 原生录入控件；标签、键盘与业务值在平台边界一次映射。 */
import { Input, Textarea } from '@tarojs/components';

/** 受控输入的最小协议。长度由所属业务提供，姓名与手机号等资料不经过浏览器自动填充。 */
export interface FieldControlProps {
  kind: 'text' | 'phone' | 'search' | 'message';
  label: string;
  placeholder: string;
  className: string;
  limit: number;
  disabled?: boolean;
  value: string;
  onChange: (value: string) => void;
}

/** 搜索使用键盘搜索确认键，长留言用独立多行输入，二者均直接返回本次输入的文本。 */
export default function FieldControl({ kind, limit, label, onChange, ...props }: FieldControlProps) {
  const attributes = { ...props, 'aria-label': label, maxlength: limit };
  if (kind === 'message') {
    return <Textarea {...attributes} onInput={(event) => onChange(event.detail.value)} />;
  }
  return (
    <Input
      {...attributes}
      type={kind === 'phone' ? 'number' : 'text'}
      confirmType={kind === 'search' ? 'search' : 'done'}
      placeholderClass="guide-search__placeholder"
      onInput={(event) => onChange(event.detail.value)}
    />
  );
}
