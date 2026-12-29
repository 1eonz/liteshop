# 栖和独立品牌站

在此目录单独使用 Node 22、pnpm 9。通过显式 link 读取 `packages/shared-tokens/v2`，不安装外层工作区。使用 Next 14 App Router、React 18 与 Tailwind CSS 4，静态包写入 `out/`。保留旧版官网与 v1 服务。完整验收边界见[计划](../../../plans/plan-55.md)。

## 本机试用

1. `pnpm install --frozen-lockfile --ignore-scripts` 使用本目录锁。若当前电脑使用独立缓存，先按[环境清单](../../../docs/环境准备清单.md)选择 Node 和 pnpm。
2. `pnpm studio` 只在 [本机编辑器](http://127.0.0.1:4191/) 启动。仅在可信的本机使用，不转发端口。开发工具可读取工程源码，不能用作远程管理后台。修改右侧内容、页面或站点。支持页面增删、排序、首页选择、改路径、标题、单页摘要、站内链接和锚点。路径由小写字母、数字、短横线组成，最长 48 个字符，保留管理路径。
3. 点击画布选择组件或从左栏添加。框架提供 Navbar 和 Footer，正文有 Section、Divider、Hero、HeroSplit、Features、Stats、LogoWall、Testimonials、Pricing、FAQ、ImageWithText、ContactForm、CTA。用按钮排序、复制和移除，手机模式核对小屏，预览模式操作站内链接和问答。撤销和重做保留最近 50 次修改。默认原稿提供栖和四个示例页面。咨询仅本机生成文字并由访客主动复制，无后台收件或外部发送。
4. 导出当前 JSON 可留存版本，导入先检查 512 KiB 大小、结构和引用。每个页面 1 至 24 个区块，整个站点 2 至 12 页。关键词、标题和段落为纯文字。图片限随包五张日用插画，站点图标随包。素材均取自项目移动商城 assets 下的 ritual、care、towel、bottle、mask 和 brand，不含受限商品。数据只对应该演示门店，不连接成交、用户、库存或商户。公开前按真实业务审校，勿填个人或保密资料。
5. 保存会用原稿版本校验并原子替换 `content/site.json`。冲突时先导出当前修改，再重新读取其他窗口的新稿。若进程异常退出留下 `content/site.json.lock`，先确认已无写入，保留原稿备份后人工核对。生成静态站只调用本工程 Next 构建并覆盖本机 `out/`。构建失败只检查本机终端，不上传、不发布。
6. `pnpm dev` 在 [本机开发站](http://127.0.0.1:4190/) 查看已保存内容。不要与构建共用 Next 缓存目录。构建后可在本目录执行 `python -m http.server 4190 --bind 127.0.0.1 --directory out` 只读预览，只托管 out。部署方应启用目录首页和 404.html。未配置 SITE_ORIGIN 时页面禁止索引，robots 拒绝抓取。指定核准的 HTTPS 根来源后重建才生成 canonical、分享图片、结构化数据和可索引页面地图。动画按系统减少动态偏好关闭。

## 复验

依次执行 `pnpm typecheck`、`pnpm lint`、`pnpm test`、`pnpm build`。准备 Playwright Chromium 后运行 `pnpm smoke`，另开本机编辑器时可运行 `pnpm smoke --studio`。冒烟脚本使用初始四页样例，修改样例后应同步业务断言。检查 320、390、1366 像素、键盘、减少动画、axe、咨询复制反馈、导入与撤销；截图只到忽略的 test-results。文件写入和版本冲突在系统临时文件验证，不覆盖用户原稿。

TypeScript 严格检查全部官网、编辑器与测试文件。Next 自动生成 next-env.d.ts，构建缓存和临时日志不上交。格式为 Prettier 3、两空格、无分号和单引号。依赖只从独立锁读取，编辑器通过 Vite 开发入口装载，不随官网构建。
