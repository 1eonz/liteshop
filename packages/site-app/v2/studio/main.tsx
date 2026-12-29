/** 编辑器入口。开发工具只在独立的回环服务内运行。 */
import { createRoot } from 'react-dom/client'
import Studio from './Studio'
import './studio.css'
createRoot(document.getElementById('root')!).render(<Studio />)
