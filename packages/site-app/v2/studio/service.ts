/** 编辑器的固定同源请求与文件交换，重大操作不自动重放。 */
import { MAX_BYTES, readProject, projectSchema, type Project } from '../src/site/schema'
import { words } from './words'
/** 原稿、已验证的初始内容和修订号始终成对返回。 */
export interface Draft {
  revision: string
  project: Project
}
// 文件读写只等 15 秒，静态构建涉及编译和预渲染，独立保留五分钟。停止等待不会终止服务端写入。
const FILE_WAIT_MS = 15_000
const BUILD_WAIT_MS = 300_000

/** 保存回包丢失、过期或未确认时需要重新核对磁盘内容，不能自动重放写入。 */
class CheckSavedDraft extends Error {}
/** 已获服务器明确答复，不需要猜测是否写入。 */
class OperationRejected extends Error {}

/** 只读校验响应中的版本与项目结构，避免异常响应把正常画布替换成空状态。 */
function draftFrom(value: unknown): Draft {
  if (!value || typeof value !== 'object' || !('revision' in value) || !('project' in value))
    throw new Error(words.loadFailed)
  const project = projectSchema.safeParse(value.project)
  if (!project.success || typeof value.revision !== 'string' || !/^[0-9a-f]{64}$/.test(value.revision))
    throw new Error(words.loadFailed)
  return { revision: value.revision, project: project.data }
}

/** 页面只使用固定操作和公开提示。异常正文、配置路径和第三方错误均不回显。 */
async function send(method: 'GET' | 'PUT' | 'POST', revision?: string, body?: string): Promise<unknown> {
  const building = method === 'POST'
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), building ? BUILD_WAIT_MS : FILE_WAIT_MS)
  try {
    const response = await fetch(building ? '/__build' : '/__site', {
      method,
      body,
      signal: controller.signal,
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      headers: revision ? { 'Content-Type': 'application/json', 'If-Match': revision } : {},
    })
    if (response.status === 423) throw new OperationRejected(words.locked)
    if (response.status === 409 && building) throw new OperationRejected(words.conflict)
    if (response.status === 422 && building) throw new OperationRejected(words.buildFailed)
    if (response.status === 422 && method === 'PUT') throw new OperationRejected(words.failure)
    if (!response.ok) throw new Error()
    return await response.json()
  } catch (error) {
    if (error instanceof OperationRejected) throw error
    if (method === 'PUT') throw new CheckSavedDraft()
    throw new Error(building ? words.buildUnknown : words.loadFailed)
  } finally {
    clearTimeout(timer)
  }
}

/** 读取当前原稿，同一入口也用于校对未收到回执的写入。 */
function load() {
  return send('GET').then(draftFrom)
}

/** 保留用户正在编辑的内容。仅当落盘版本与本次完整项目相同，才允许采用新修订号。 */
async function save(draft: Draft, onVerify: () => void): Promise<Draft> {
  // 属性顺序由校验后的模型统一。新添区块的属性插入顺序可能与磁盘文档不同。
  const content = JSON.stringify(readProject(JSON.stringify(draft.project)))
  try {
    const saved = draftFrom(await send('PUT', draft.revision, content))
    if (JSON.stringify(saved.project) === content) return saved
    throw new CheckSavedDraft()
  } catch (error) {
    // 旧窗口冲突和回包丢失都可能对应前一次已成功的相同内容，先读一次最新版本。
    if (
      !(error instanceof CheckSavedDraft) &&
      !(error instanceof Error && error.message === words.loadFailed)
    )
      throw error
    onVerify()
    const latest = await load().catch(() => {
      throw new Error(words.unverified)
    })
    if (JSON.stringify(latest.project) === content) return latest
    throw new Error(latest.revision === draft.revision ? words.notSaved : words.conflict)
  }
}
export const siteService = {
  /** 重新读取最近一次保存的版本。 */
  load,
  /** 保存时服务端再次核对修订和配置完整性。 */
  save,
  /** 只构建最后保存的版本，输出到本地 out。 */
  build: (revision: string): Promise<unknown> => send('POST', revision, '{}'),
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
