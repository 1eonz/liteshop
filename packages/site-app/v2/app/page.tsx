/** 首页根据发布配置选择，路径始终为 /。 */
import { home, metadataFor } from '../src/site/load'
import PublishedPage from '../src/site/PublishedPage'
export const metadata = metadataFor(home)
/** 静态导出当前首页，不发起运行时网络请求。 */
export default function Home() {
  return <PublishedPage page={home} />
}
