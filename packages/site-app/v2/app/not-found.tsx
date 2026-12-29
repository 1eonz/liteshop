/** 缺页只提供本站首页恢复，不把请求路径反射到页面。 */
import { project } from '../src/site/load'
import { words } from '../src/site/content'
/** 本地静态服务器使用该文件作为无匹配路径的响应内容。 */
export default function MissingPage() {
  return (
    <main className="brand-site brand-missing">
      <h1>{words.notFound}</h1>
      <p>{project.notFound}</p>
      <a href="/">{words.home}</a>
    </main>
  )
}
