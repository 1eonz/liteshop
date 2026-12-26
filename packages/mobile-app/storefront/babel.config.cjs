/** Taro 统一处理 TypeScript、JSX 与各端代码转换，避免同一份 JSX 被重复编译。 */
module.exports = {
  presets: [['taro', { framework: 'react', ts: true }]],
};
