# Plan 42　商城与商家端体验

接续 [Plan 41](plan-41.md) 和 [Plan 45](plan-45.md)。在独立 v2 的 `feat/plan-41` 开发。先读 [编码规范](../docs/编码规范.md)、[设计规范 §26、27](../docs/设计规范.md)、[架构说明](../docs/架构说明.md) 和 [v2 契约](../docs/api-contracts/v2/README.md)。主 Agent 按域串行验收，每批只提交本域，本计划验收后统一推送。

## 设计与实现

商家端以仓库的桌面 [经营看板](../docs/stitch-reference/7aa0a4c707954733bc7de1f0bdbecff4.png)、[商品规格](../docs/stitch-reference/0f3a53128c994d9ebc1dd66595982e49.png)、[订单](../docs/stitch-reference/654c8f0f49974477abb62ee64efb1f2e.png) 和 [售后](../docs/stitch-reference/76b8b13067b34cc3bc4103a510a7b948.png) 为信息布局参考。采用 v2 的主题、权限和真实店铺数据。十个工作区和七个岗位保留原有访问边界。

1. 运营台按业务任务组织指标、待办和商品信息，商品表单能辨认素材内容、选中状态和无效值。订单履约与售后明确下一步、处理结果、重试和退出。空店、窄屏、键盘、读屏及并发提交分别核实。上传能力在 Plan 43 接入。
2. 买家端核对四个 tab、商品与交易、订单服务分包的视觉和操作。改进商品陈列、图片加载、搜索恢复、订单与售后进度和失败反馈。沿用受控跳转、范围撤回、匿名 H5 和过期会话处理。检查装修与固定首页。
3. 按个人习惯使用具名组件和 Hooks，局部组件就近维护。普通请求经领域服务和 React Query，派生状态直接计算，异步请求和计时器可清理。检查中文说明、同域复用、格式与类型。仅格式化相关改动，保持原工程工具链。
4. 按[验证命令](../docs/verify-commands.md)复跑原有搜索、分组、岗位、订单、整退及装修回归。用真实本机接口验证新交互及无障碍。记录构建体积、重复资源、可见页请求和凭据隔离。禁止以模拟环境代替微信真机、正式商户及生产验收。

## 交付判据

六项分别是搜索恢复、岗位访问、原单整退、逐页视觉与可访问性、陈列与选图、订单及售后反馈。逐项记录实测与待测。真实营业按 [商用核验](../docs/v2开店与商用核验.md) 另行核对。

## 移动设计核对

原始参考是 LiteShop H5 手机稿。微信与 H5 共用 v2 的 Taro 页面，商品可见范围、品牌与授权来自当前门店。原图中的促销、物流轨迹和销量必须有对应业务数据才能展示。

| 原图 | v2 入口 | 复核内容 |
|---|---|---|
| [十组件首页](../docs/stitch-reference/4f4252f1e3014335839a7438a4ed721a.png) | [首页](../packages/mobile-app/storefront/src/pages/home/index.tsx)和[发布布局](../packages/mobile-app/storefront/src/pages/home/components/PublishedLayout.tsx) | 核对搜索、主图、类目、双列商品、四个 tab。装修首批五组件可配置，门店公示及准入始终独立 |
| [商品与规格](../docs/stitch-reference/8c340852df3343eab75961d29c750ca2.png) | [商品详情](../packages/mobile-app/storefront/src/browse/product/index.tsx) | 展示真实图片、价格和可选规格。检查无货、撤权、登录恢复、关闭抽屉及焦点 |
| [我的订单](../docs/stitch-reference/e57749643dae4d209ae9a94afc722bce.png) | [订单列表](../packages/mobile-app/storefront/src/orders/list/index.tsx) | 筛选、状态、金额和原单操作可辨识。列表避免暴露受限标题、图片、规格与地址 |
| [订单履约](../docs/stitch-reference/cf820df9698044dd95752257cca8a7b2.png) | [原单详情](../packages/mobile-app/storefront/src/orders/detail/index.tsx) | 只显示已登记的物流与服务进度，核对退款未决、交运、签收和重新查询 |

改版前对本机 H5 默认首页进行一次隔离访问，首次读取只有 `getShop` 和 `listProducts`。390 像素下首页、日用商品详情和规格抽屉通过 axe 自动检查。该次观测不代表真机首屏耗时。
