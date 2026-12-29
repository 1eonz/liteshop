/** Vite 专用本机桥接。仅开发工作区加载，即使站点构建成功也没有线上发布操作。 */
import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import type { IncomingMessage } from 'node:http'
import type { Plugin } from 'vite'
import { MAX_BYTES } from '../../src/site/schema'
import { current, save, StaleDraft } from './files'

/** 精确限制来源、请求类型及回环地址，拒绝跨站表单、非本机来源和历史页面迟到的提交。 */
export function allowed(req: IncomingMessage) {
  const { host, origin } = req.headers
  if (host !== '127.0.0.1:4191' || req.socket.remoteAddress !== '127.0.0.1') return false
  if (origin && origin !== 'http://' + host) return false
  return (
    req.method === 'GET' ||
    (origin === 'http://' + host &&
      req.headers['content-type'] === 'application/json' &&
      typeof req.headers['if-match'] === 'string')
  )
}
/** 累计真实字节数，分块上传不能绕过限制。 */
async function readRequest(req: IncomingMessage) {
  let size = 0
  const parts: Buffer[] = []
  for await (const chunk of req) {
    const part = Buffer.from(chunk)
    size += part.length
    if (size > MAX_BYTES) throw new Error('配置过大')
    parts.push(part)
  }
  return Buffer.concat(parts).toString('utf8')
}
/** 只允许执行官方构建入口，日志保留在本机终端，不向页面透传堆栈或环境内容。 */
async function build(base: string) {
  const cli = createRequire(join(base, 'package.json')).resolve('next/dist/bin/next')
  return new Promise<void>((resolve, reject) => {
    const child = spawn(process.execPath, [cli, 'build'], {
      cwd: base,
      stdio: 'inherit',
      windowsHide: true,
      env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' },
    })
    child.once('error', reject)
    child.once('close', (code) => (code === 0 ? resolve() : reject(new Error('构建失败'))))
  })
}
/** 开发服务器内同一时间只处理一次保存或构建，失败后解除互斥锁。 */
export function studioBridge(base: string): Plugin {
  const file = join(base, 'content/site.json')
  let writing = false
  return {
    name: 'local-brand-editor',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const path = req.url
        if (
          req.headers.host !== '127.0.0.1:4191' ||
          (req.headers.origin && req.headers.origin !== 'http://127.0.0.1:4191')
        ) {
          res.writeHead(403).end()
          return
        }
        res.setHeader('X-Frame-Options', 'DENY')
        res.setHeader('Referrer-Policy', 'no-referrer')
        if (path !== '/__site' && path !== '/__build') {
          next()
          return
        }
        res.setHeader('Content-Type', 'application/json')
        res.setHeader('Cache-Control', 'private, no-store')
        if (!allowed(req)) {
          res.writeHead(403).end()
          return
        }
        if (path === '/__site' && req.method === 'GET') {
          try {
            res.end(JSON.stringify(await current(file)))
          } catch {
            res.writeHead(422).end()
          }
          return
        }
        if ((path === '/__site' && req.method !== 'PUT') || (path === '/__build' && req.method !== 'POST')) {
          res.writeHead(405).end()
          return
        }
        if (writing) {
          res.writeHead(423).end()
          return
        }
        writing = true
        try {
          const version = req.headers['if-match'] ?? ''
          if (path === '/__site') {
            const result = await save(file, version, await readRequest(req))
            res.end(JSON.stringify(result))
          } else {
            if ((await current(file)).revision !== version) throw new StaleDraft()
            await build(base)
            res.end('{}')
          }
        } catch (error) {
          res.writeHead(error instanceof StaleDraft ? 409 : 422).end()
        } finally {
          writing = false
        }
      })
    },
  }
}
