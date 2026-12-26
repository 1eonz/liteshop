/** H5 专用。原生 button 提供 Tab、回车与空格语义，并正确处理 disabled=false。 */
import type { ActionControlProps } from './ActionControl';
import './controls.h5.css';

/** 使用平台原生按钮保留焦点和键盘交互，不把浏览器实现引入微信产物。 */
export default function ActionControl({ loading, ...props }: ActionControlProps) {
  return <button type="button" aria-busy={loading} {...props} />;
}
