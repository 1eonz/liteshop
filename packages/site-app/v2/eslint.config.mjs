/** 独立官网源文件规则，商家编辑工具与公开站共同检查。 */
import js from '@eslint/js'
import typed from 'typescript-eslint'
import hooks from 'eslint-plugin-react-hooks'
export default typed.config(
  { ignores: ['.next/**', 'out/**', 'next-env.d.ts'] },
  js.configs.recommended,
  ...typed.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    plugins: { 'react-hooks': hooks },
    rules: { ...hooks.configs.recommended.rules },
  },
  {
    files: ['tests/*.mjs'],
    languageOptions: {
      globals: {
        process: 'readonly',
        console: 'readonly',
        URL: 'readonly',
        fetch: 'readonly',
        setTimeout: 'readonly',
        document: 'readonly',
        window: 'readonly',
      },
    },
  },
)
