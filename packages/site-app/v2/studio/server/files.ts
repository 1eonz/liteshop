/** 单机配置存取。文件摘要用于多窗口乐观并发判断，不用作身份凭据。 */
import { createHash, randomUUID } from 'node:crypto'
import { readFile, writeFile, rename, unlink, open } from 'node:fs/promises'
import { readProject } from '../../src/site/schema'

/** 标识自读取后文件被其他窗口修改。冲突必须交给使用者复核，不能自动覆盖。 */
export class StaleDraft extends Error {}
/** 读取原始字节的版本，返回给编辑器的配置仍按统一规则反序列化。 */
export async function current(path: string) {
  const raw = await readFile(path, 'utf8')
  return { revision: createHash('sha256').update(raw).digest('hex'), project: readProject(raw) }
}
/** 所有本工具写入共用排他锁。临时文件和原稿在同一目录，成功替换前原稿一直可读。 */
export async function save(path: string, revision: string, raw: string) {
  const project = readProject(raw)
  const content = JSON.stringify(project, null, 2) + '\n'
  readProject(content)
  const temp = path + '.' + randomUUID() + '.tmp'
  const lock = path + '.lock'
  const handle = await open(lock, 'wx', 0o600)
  let written = false
  try {
    if ((await current(path)).revision !== revision) throw new StaleDraft()
    await writeFile(temp, content, { flag: 'wx', mode: 0o600 })
    written = true
    await rename(temp, path)
    written = false
    return await current(path)
  } finally {
    await handle.close()
    await unlink(lock)
    if (written) await unlink(temp)
  }
}
