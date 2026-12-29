/** 编辑器的固定同源请求与文件交换，重大操作不自动重放。 */
import { MAX_BYTES, readProject, type Project } from '../src/site/schema'
import { words } from './words'
/** 原稿、已验证的初始内容和修订号始终成对返回。 */
export interface Draft {
  revision: string
  project: Project
}
/** 服务器只通过状态码报告错误，任何内部响应都不作为 HTML 插入。 */
async function send(path: string, method: string, revision?: string, body?: string) {
  const response = await fetch(path, {
    method,
    body,
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    headers: revision ? { 'Content-Type': 'application/json', 'If-Match': revision } : {},
  })
  if (!response.ok)
    throw new Error(
      response.status === 409 ? words.conflict : response.status === 423 ? words.locked : words.failure,
    )
  return response.json()
}
export const siteService = {
  /** 重新读取最近一次保存的版本。 */
  load: (): Promise<Draft> => send('/__site', 'GET'),
  /** 保存时服务端再次核对修订和配置完整性。 */
  save: (draft: Draft): Promise<Draft> =>
    send('/__site', 'PUT', draft.revision, JSON.stringify(draft.project)),
  /** 只构建最后保存的版本，输出到本地 out。 */
  build: (revision: string): Promise<unknown> => send('/__build', 'POST', revision, '{}'),
  /** 在内存检查大小和规则，导入失败保留当前编辑状态。 */
  async importFile(file: File) {
    if (file.size > MAX_BYTES) throw new Error(words.large)
    return readProject(await file.text())
  },
  /** 导出为本机 JSON 快照，浏览器完成下载后释放临时 URL。 */
  download(project: Project) {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' }),
    )
    const link = document.createElement('a')
    link.download = 'brand-site.json'
    link.href = url
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  },
}
