/** 新版工作台只在本机开发，端口与独立 API 的跨域白名单保持一致。 */
import { fileURLToPath } from 'node:url'
import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const localServer = { host: '127.0.0.1', port: 4181, strictPort: true }

/** 显式允许两个共享 v2 目录，开发服务器无需读取旧前端与后端配置。 */
function projectPath(relative: string) {
  return fileURLToPath(new URL(relative, import.meta.url))
}

export default defineConfig({
  plugins: [react(), tailwind()],
  server: {
    ...localServer,
    fs: { allow: ['.', '../../shared-types/v2/', '../../shared-tokens/v2/'].map(projectPath) },
  },
  preview: localServer,
  // 仅离线覆盖率测量需要还原源码位置，常规产物中不携带映射文件。
  build: { sourcemap: process.env.ADMIN_COVERAGE === '1' ? 'hidden' : false },
})
