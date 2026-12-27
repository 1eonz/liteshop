/** 开发与预览仅在本机，正式产物独立输出并在构建时校验 API 来源。 */
import { fileURLToPath } from 'node:url'
import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { releaseOrigin } from './src/release.ts'

const localServer = { host: '127.0.0.1', port: 4181, strictPort: true }

/** 显式允许两个共享 v2 目录，开发服务器无需读取旧前端与后端配置。 */
function projectPath(relative: string) {
  return fileURLToPath(new URL(relative, import.meta.url))
}

export default defineConfig(({ mode, command }) => {
  const release = mode === 'release'
  if (release && command !== 'build') throw new Error('正式配置仅用于离线构建')
  const origin = release ? releaseOrigin(process.env.ADMIN_API_ORIGIN) : 'http://127.0.0.1:8110'
  return {
    define: { __LOCAL__: !release, __API_ORIGIN__: JSON.stringify(origin) },
    plugins: [react(), tailwind()],
    server: {
      ...localServer,
      fs: { allow: ['.', '../../shared-types/v2/', '../../shared-tokens/v2/'].map(projectPath) },
    },
    preview: localServer,
    // 仅离线覆盖率测量需要还原源码位置，常规产物中不携带映射文件。
    build: {
      outDir: release ? 'dist/release' : 'dist',
      sourcemap: !release && process.env.ADMIN_COVERAGE === '1' ? 'hidden' : false,
    },
  }
})
