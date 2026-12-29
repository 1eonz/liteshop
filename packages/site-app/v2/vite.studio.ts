/** 本机编辑器只绑定回环端口。配置文件位置和构建程序由工程固定，不接受客户端指定路径、命令或网络来源。 */
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { resolve } from 'node:path'
import { studioBridge } from './studio/server/bridge'

const base = process.cwd()
export default defineConfig({
  root: resolve(base, 'studio'),
  publicDir: resolve(base, 'public'),
  plugins: [react(), studioBridge(base)],
  server: {
    host: '127.0.0.1',
    port: 4191,
    strictPort: true,
    cors: false,
    fs: {
      strict: true,
      allow: [
        resolve(base, 'studio'),
        resolve(base, 'src'),
        resolve(base, 'app'),
        resolve(base, 'public'),
        resolve(base, 'node_modules'),
        resolve(base, '../../shared-tokens/v2'),
      ],
    },
  },
})
