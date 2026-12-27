/** 一个入口编译两个平台。输出分目录，避免构建 H5 时清空开发者工具正在使用的微信包。 */
import { defineConfig } from '@tarojs/cli';
import { resolve } from 'node:path';
import { ProvidePlugin } from 'webpack';
import { resolveEnvironment } from './environment';
import { buildArtwork } from './artwork';
import { messages } from '../src/i18n';

const options = resolveEnvironment(
  process.env.TARO_ENV, process.env.STOREFRONT_MODE, process.env.STOREFRONT_API_ORIGIN, process.env.STOREFRONT_APP_ID,
  process.env.STOREFRONT_MERCHANT_ID, process.env.STOREFRONT_SHOP_CODE, process.env.STOREFRONT_SHOPS,
);
const artwork = buildArtwork(options, process.env.QIHE_APPROVED_ARTWORK, process.env.STOREFRONT_ARTWORK_DIR);
const outputRoot = (options.local ? 'dist/' : 'dist/release/') + options.platform;

// 主题尺寸已经按逻辑像素定义，布局由百分比和弹性盒子适配屏宽，关闭二次换算以保持 44px 触摸区域。
const postcss = { pxtransform: { enable: false } };
// Query 5 默认发布原生私有字段。两端先交给 Babel 降级，兼容微信运行时与 Taro H5 压缩器。
const compile = { include: [resolve(__dirname, '../node_modules/@tanstack')] };
export default defineConfig<'webpack5'>({
  projectName: 'qihe-storefront',
  designWidth: 750,
  // H5 运行时初始化原生 tabBar 时会读取该比例，业务样式仍使用逻辑像素。
  deviceRatio: { 750: 1 },
  sourceRoot: 'src',
  outputRoot,
  // 按单个源文件复制，目录内未核准的其他文件永远不进包。
  copy: {
    patterns: Array.from(artwork.files, ([target, from]) => ({ from, to: outputRoot + '/' + target })),
    options: {},
  },
  framework: 'react',
  compiler: { type: 'webpack5', prebundle: { enable: false } },
  // 默认 H5 quote_keys 会把外部模块的私有字段 #name 错写成非法的 #"name"。
  terser: { config: { output: { quote_keys: false } } },
  plugins: ['@tarojs/plugin-framework-react', '@tarojs/plugin-platform-weapp', '@tarojs/plugin-platform-h5'],
  defineConstants: {
    __LOCAL_SIMULATION__: JSON.stringify(options.local),
    // 页面渲染、请求白名单和门店授权基准共用构建期的渠道决定。
    __PUBLIC_BROWSE_ONLY__: JSON.stringify(options.publicOnly),
    __API_ORIGIN__: JSON.stringify(options.origin),
    __MERCHANT_ID__: JSON.stringify(options.merchantId),
    __SHOP_CODE__: JSON.stringify(options.shopCode),
    __APPROVED_SHOPS__: JSON.stringify(options.shops),
    __STORE_ARTWORK__: JSON.stringify(artwork.index),
  },
  mini: {
    compile,
    postcss,
    // 报价与订单共用这三份清单资源，排除分包内复制，保留一份在公共块中。
    optimizeMainPackage: {
      enable: true,
      exclude: ['features/orders/OrderGroups.tsx', 'features/orders/groups.css', 'words/checkout.ts']
        .map((file) => resolve(__dirname, '../src', file)),
    },
    // React Query 的查询在执行时直接构造 AbortController。仅微信包为自由变量提供回退，不改写宿主全局。
    webpackChain(chain) {
      chain.plugin('weapp-cancellation').use(ProvidePlugin, [{
        AbortController: [resolve(__dirname, '../src/platform/cancellation.ts'), 'supportedAbortController'],
      }]);
    },
  },
  h5: {
    compile,
    // 调整 H5 的公共依赖分块，并按本地覆盖率测量需要生成隐藏的源码映射。
    webpackChain(chain) {
      // 按需页面共用 Taro、React Query 和会话逻辑，避免每个懒加载块重复附带依赖。
      const split = chain.optimization.get('splitChunks');
      chain.optimization.splitChunks({ ...split, chunks: 'all' });
      // 仅本地覆盖测量显式启用，不在页面引用映射文件，普通构建与发布构建均关闭。
      if (options.local && process.env.STOREFRONT_COVERAGE === '1') chain.devtool('hidden-source-map');
    },
    publicPath: '/',
    staticDirectory: 'static',
    router: { mode: 'hash' },
    htmlPluginOption: { title: messages.brand, favicon: resolve(__dirname, '../src/assets/icons/brand.png') },
    devServer: { host: '127.0.0.1', port: 4180 },
    postcss,
  },
});
