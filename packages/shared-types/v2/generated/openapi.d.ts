/** 由 docs/api-contracts/v2/openapi.yaml 自动生成。变更契约后请运行 pnpm generate，勿手改。 */
/** 契约 SHA-256 c3e4a0cc7d0ea97b0d2dd83253ecd2275988741c73257dc6f222a07ada1f98d0 */
export interface paths {
    "/shop": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 查询本店可公开的服务范围与公示 */
        get: operations["getShop"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/age-confirmations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** 记录本次年满十八周岁声明 */
        post: operations["confirmAge"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sessions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** 微信登录或本地模拟登录，不要求手机号 */
        post: operations["login"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/sessions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** 独立运营账号登录 */
        post: operations["adminLogin"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sessions/current": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** 注销当前买家或商家会话 */
        delete: operations["logout"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/products": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 按可见范围检索商品 */
        get: operations["listProducts"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/products/{productId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 查看商品和可售规格，隐藏不可见商品 */
        get: operations["getProduct"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/cart": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 读取当前用户购物车 */
        get: operations["getCart"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/cart/items/{skuId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** 添加或调整购物车数量 */
        put: operations["setCartItem"];
        post?: never;
        /** 删除本人购物车行，受限行也允许删除 */
        delete: operations["deleteCartItem"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/addresses": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 查询收货地址 */
        get: operations["listAddresses"];
        put?: never;
        /** 按用户意愿新增并保存收货地址 */
        post: operations["createAddress"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/addresses/{addressId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** 修改本人的收货地址 */
        put: operations["updateAddress"];
        post?: never;
        /** 删除本人的收货地址，不改动订单快照 */
        delete: operations["deleteAddress"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/quotes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** 按分组运费、价格和适用条件试算，不锁库存 */
        post: operations["createQuote"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/orders": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 按状态查询本人的订单摘要 */
        get: operations["listOrders"];
        put?: never;
        /** 核对报价、购买确认和库存，按批次锁定 */
        post: operations["createOrder"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/orders/{orderId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 查询原订单、支付状态、物流及服务进度 */
        get: operations["getOrder"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/orders/{orderId}/cancellations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** 确认未支付后取消订单 */
        post: operations["cancelOrder"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/orders/{orderId}/payments": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** 创建或复用当前订单的支付尝试 */
        post: operations["startPayment"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/orders/{orderId}/payment-checks": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** 按原支付核对支付渠道结果 */
        post: operations["checkPayment"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/local/payments/{paymentId}/results": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** 本机模拟支付渠道，非本地模式禁用 */
        post: operations["simulatePayment"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/orders/{orderId}/receipts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** 核验交付条件，适用微信收货组件的订单须额外核实 */
        post: operations["confirmReceipt"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/orders/{orderId}/tickets": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** 按订单行申请服务、质量反馈或退款 */
        post: operations["createTicket"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/summary": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 查看当前店铺订单和库存汇总 */
        get: operations["getSummary"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/settings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 查询经营范围、核验依据与当前启用状态 */
        get: operations["getSettings"];
        /** 按店铺版本更新两项类目开关和药师在岗状态 */
        put: operations["updateSettings"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/products": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 商品、上下架和批次明细 */
        get: operations["listAdminProducts"];
        put?: never;
        /** 创建下架商品和首批规格 */
        post: operations["createProduct"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/products/{productId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** 按原版本调整商品上下架状态 */
        put: operations["updateProduct"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/skus/{skuId}/batches": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** 入库新批次 */
        post: operations["addBatch"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/batches/{batchId}/recalls": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** 冻结批次并追溯关联订单 */
        post: operations["recallBatch"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/orders": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 查询本店订单摘要 */
        get: operations["listAdminOrders"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/orders/{orderId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 本店仓配与发货审核信息 */
        get: operations["getAdminOrder"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/orders/{orderId}/shipments": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** 复核后逐组登记物流并出库 */
        post: operations["shipOrder"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/orders/{orderId}/shipping-checks": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** 核对微信发货同步，不重走出库 */
        post: operations["checkShipping"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/tickets": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 查询服务、质量与退款处理记录 */
        get: operations["listTickets"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/tickets/{ticketId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** 处理售后，退款需要额外核对支付和履约状态 */
        put: operations["replyTicket"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/audit-logs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 查看脱敏操作审计 */
        get: operations["listAudit"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/payments/wechat/callback": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** 微信支付 API v3 通知。按原始请求体验签、解密和校验，成功持久化再应答。 */
        post: operations["wechatCallback"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/access": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 读取本账号的店铺与有效权限 */
        get: operations["getAccess"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/staff": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 查看本店员工及岗位 */
        get: operations["listStaff"];
        put?: never;
        /** 新建本店员工 */
        post: operations["createStaff"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/staff/{staffId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** 调整岗位、启停账号或重置密码并撤销旧会话 */
        put: operations["updateStaff"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/password": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** 修改本人密码并重新登录 */
        put: operations["changePassword"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/profile": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 查看本店经营公示与授权期限 */
        get: operations["getStoreProfile"];
        /** 按复核依据维护公示和两类经营上限，变更后须重新开通 */
        put: operations["updateStoreProfile"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/categories": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 读取本店全部分类和启停状态 */
        get: operations["listAdminCategories"];
        put?: never;
        /** 创建固定类目下的展示分类 */
        post: operations["createCategory"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/categories/{categoryId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** 修改分类名称、顺序或启停状态 */
        put: operations["updateCategory"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/products/{productId}/draft": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** 修改已下架资料及其规格 */
        put: operations["updateProductDraft"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/products/{productId}/archive": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** 归档或恢复已下架商品 */
        put: operations["archiveProduct"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/store-pages": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 按本店经营设置权限读取首页草稿与发布快照 */
        get: operations["getStorePages"];
        /** 按店铺装修修订号处理一次草稿、发布、回退或撤回操作 */
        put: operations["updateStorePages"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/supply": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 查看本店仓库与获准的供应商资料 */
        get: operations["getSupply"];
        /** 新建或按修订更新供应商或仓库 */
        put: operations["updateSupply"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/purchases": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 查询本店采购单 */
        get: operations["listPurchases"];
        put?: never;
        /** 按本店供应商与规格建立待收货采购单 */
        post: operations["createPurchase"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/purchases/{purchaseId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** 核验采购修订后收货、取消或退回 */
        put: operations["updatePurchase"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/stock-moves": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 查看本店批次分仓余额和流水 */
        get: operations["listStockMoves"];
        put?: never;
        /** 按预期库存盘点或调拨 */
        post: operations["createStockMove"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/reports/profit": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 按收款日查询逐行实收、已退、成本及利润 */
        get: operations["getProfitReport"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/orders/{orderId}/costs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** 登记原单实际物流支出或规格单位成本 */
        put: operations["updateOrderCosts"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/campaigns": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 分页查看本店营销活动及核销统计 */
        get: operations["listCampaigns"];
        put?: never;
        /** 创建本店日用品营销活动 */
        post: operations["createCampaign"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/campaigns/{campaignId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** 按修订暂停或恢复本店活动 */
        put: operations["updateCampaign"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/membership": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 查询本人本店会员、积分与权益 */
        get: operations["getMembership"];
        /** 主动加入或退出本店会员及领取活动券 */
        put: operations["updateMembership"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/store-previews": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** 为已保存草稿签发五分钟预览 */
        post: operations["createStorePreview"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/store-previews/{previewId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** 撤销本店草稿预览 */
        delete: operations["revokeStorePreview"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/store-previews/{previewId}/wechat-code": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 由原签发人在有效期内读取本店微信体验版预览图 */
        get: operations["getPreviewWechatCode"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-previews": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** 检查短时授权并只读打开本店装修布局 */
        post: operations["openStorePreview"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/freight": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 查看门店分组运费规则和当前版本 */
        get: operations["getFreight"];
        /** 按原版本整体提交运费与禁运地区 */
        put: operations["updateFreight"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/inventory-entries": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 按订单或规格查看本店逐批次库存流水 */
        get: operations["listInventory"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/reports/sales": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 读取近七天收退款趋势与商品销量前十 */
        get: operations["getSalesReport"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/orders/{orderId}/changes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** 复核版本后备注、取消、同省改址或单行减价 */
        post: operations["changeOrder"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/tickets/{ticketId}/inspections": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** 按发货批次登记实收并判定隔离或合格入库 */
        post: operations["inspectReturn"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/funds": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 按东八区记账日查看本店收退款明细 */
        get: operations["listFunds"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/reconciliations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 按记账日重看最近一次核对结果 */
        get: operations["getStatement"];
        put?: never;
        /** 按本店和记账日逐笔比对标准账单并保留结果 */
        post: operations["compareStatement"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/artworks": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 本店按类目分页选图 */
        get: operations["listArtworks"];
        put?: never;
        /** 上传并规范化一张本店商品图 */
        post: operations["uploadArtwork"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/artworks/{imageKey}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** 停用本店未引用的上传图 */
        delete: operations["archiveArtwork"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/notifications": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 读取本人本店订阅及最近服务通知 */
        get: operations["getNotifications"];
        /** 本人明确选择本店通知渠道或撤销授权 */
        put: operations["updateNotifications"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/orders/{orderId}/care": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 读取本店原单凭证、药学服务及召回跟进 */
        get: operations["getOrderCare"];
        put?: never;
        /** 登记服务、跟进或重试本单通知 */
        post: operations["recordOrderCare"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/orders/{orderId}/voucher": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 读取本人本店已付款原单的销售凭证 */
        get: operations["getVoucher"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        /** @enum {string} */
        Department: "DAILY" | "PRIVATE" | "OTC";
        /** @enum {string} */
        OrderStatus: "PENDING_PAYMENT" | "PAID" | "SHIPPED" | "COMPLETED" | "CANCELLED";
        /** @enum {string} */
        PaymentStatus: "UNPAID" | "PENDING" | "SUCCESS" | "CLOSED" | "REFUNDING" | "REFUNDED";
        /** @enum {string} */
        TicketStatus: "OPEN" | "RESOLVED" | "REJECTED";
        /** @enum {string} */
        TicketKind: "SERVICE" | "QUALITY" | "REFUND";
        /** @enum {string} */
        PaymentMode: "LOCAL" | "WECHAT" | "DISABLED";
        /** @description 按 HTTP 状态返回。禁止带原始微信报文、用户资料、收货信息或库存内部记录。 */
        ApiError: {
            code: number;
            message: string;
            i18nKey: string;
            /** Format: uuid */
            requestId: string;
            field?: string;
            data?: null;
        };
        ArtworkCreate: {
            department: components["schemas"]["Department"];
            mime: "image/jpeg" | "image/png";
            /** @description 原图的标准 Base64，无 data 前缀，解码后最多 768 KiB */
            content: string;
        };
        ArtworkResponse: {
            imageKey: string;
            department: components["schemas"]["Department"];
            /** @description 规范化后的 JPEG Base64，不带前缀 */
            imageData: string;
        };
        ArtworksResponse: {
            list: components["schemas"]["ArtworkResponse"][];
            page: number;
            size: number;
            total: number;
        };
        NotificationUpdate: {
            subscribe: boolean;
            sms: boolean;
            revision: number;
        };
        ServiceNotice: {
            id: string;
            orderId: string;
            /** @enum {string} */
            kind: "RECALL" | "SHIPMENT" | "REFUND" | "SERVICE";
            /** Format: date-time */
            createdAt: string;
            subscriptionState: components["schemas"]["DeliveryState"];
            /** @description 仅商家查看召回时带出原批次编号 */
            batchId?: string;
            smsState: components["schemas"]["DeliveryState"];
        };
        /** @enum {string} */
        DeliveryState: "DISABLED" | "SIMULATED" | "FAILED" | "PENDING";
        NotificationsResponse: {
            subscribe: boolean;
            sms: boolean;
            revision: number;
            list: components["schemas"]["ServiceNotice"][];
        };
        VoucherResponse: {
            orderNo: string;
            shopName: string;
            /** Format: date-time */
            paidAt: string;
            paidCents: number;
            refundedCents: number;
            lines: components["schemas"]["VoucherLine"][];
        };
        VoucherLine: {
            title: string;
            label: string;
            quantity: number;
            unitCents: number;
            lots: string[];
            approvalNo: string;
            manufacturer: string;
        };
        CareCreate: {
            /** @enum {string} */
            kind: "PHARMACY" | "FOLLOW_UP" | "RETRY";
            note: string;
            /** @description 仅跟进或重试时指定本单的原通知 */
            noticeId?: string;
            /**
             * @description 仅召回跟进时必填
             * @enum {string}
             */
            outcome?: "UNREACHED" | "CONTACTED" | "DISPOSED";
        };
        CareRecord: {
            id: string;
            /** @enum {string} */
            kind: "PHARMACY" | "FOLLOW_UP" | "RETRY";
            note: string;
            noticeId: string;
            /** @description 本店操作人编号 */
            actorId: string;
            /** @enum {string} */
            outcome: "NOT_APPLICABLE" | "UNREACHED" | "CONTACTED" | "DISPOSED";
            /** Format: date-time */
            createdAt: string;
        };
        OrderCareResponse: {
            orderId: string;
            voucher: components["schemas"]["VoucherResponse"] | null;
            records: components["schemas"]["CareRecord"][];
            notices: components["schemas"]["ServiceNotice"][];
        };
        /** @description 本店仓库，MAIN 为适用于商城的主仓。 */
        Warehouse: {
            id: string;
            name: string;
            active: boolean;
            revision: number;
        };
        /** @description 仅限有权员工查看的本店供应商资料。 */
        Supplier: {
            id: string;
            name: string;
            active: boolean;
            revision: number;
            contact: string;
            phone: string;
            address: string;
            note: string;
        };
        /** @description 按岗位裁剪，无权读取供应商时返回空数组。 */
        SupplyResponse: {
            suppliers: components["schemas"]["Supplier"][];
            warehouses: components["schemas"]["Warehouse"][];
        };
        /** @description 新建不传编号，修改需提交当前修订号。 */
        SupplyUpdate: {
            /** @enum {string} */
            kind: "SUPPLIER" | "WAREHOUSE";
            name: string;
            id?: string;
            revision?: number;
            active?: boolean;
            contact?: string;
            phone?: string;
            address?: string;
            note?: string;
        };
        /** @description 单价与总金额均为整数分。 */
        PurchaseCreate: {
            supplierId: string;
            skuId: string;
            quantity: number;
            unitCents: number;
        };
        /** @description 仓库人员可按批实收，无权查看的金额和供应商资料以零和空串隐藏。 */
        PurchaseResponse: {
            id: string;
            supplierId: string;
            supplierName: string;
            skuId: string;
            title: string;
            skuLabel: string;
            quantity: number;
            unitCents: number;
            /** @enum {string} */
            status: "PENDING" | "RECEIVED" | "CANCELLED" | "RETURNED";
            returned: number;
            batchId: string;
            lotNo: string;
            /** Format: date */
            expiresOn: string | null;
            revision: number;
            /** Format: date-time */
            createdAt: string;
        };
        /** @description 实收包含批号及到期日，退回包含数量和依据。 */
        PurchaseUpdate: {
            /** @enum {string} */
            action: "RECEIVE" | "CANCEL" | "RETURN";
            revision: number;
            lotNo?: string;
            /** Format: date */
            expiresOn?: string;
            quantity?: number;
            reason?: string;
        };
        /** @description 本店采购单分页。 */
        PurchasesResponse: {
            list: components["schemas"]["PurchaseResponse"][];
            page: number;
            total: number;
            size: number;
        };
        /** @description 按批次计算实物数和占用数。 */
        WarehouseBalance: {
            warehouseId: string;
            physical: number;
            locked: number;
        };
        /** @description 盘点传入实盘数量，调拨传入移动数量，expected 为原仓预期件数。 */
        StockMoveCreate: {
            batchId: string;
            warehouseId: string;
            /** @enum {string} */
            action: "COUNT" | "TRANSFER";
            quantity: number;
            expected: number;
            reason: string;
            targetId?: string;
        };
        /** @description 采购、盘点或调拨时原仓变更前后的实物件数。 */
        StockMove: {
            id: string;
            batchId: string;
            warehouseId: string;
            targetId: string;
            /** @enum {string} */
            action: "COUNT" | "TRANSFER" | "RECEIVE" | "RETURN";
            quantity: number;
            before: number;
            after: number;
            reason: string;
            /** Format: date-time */
            createdAt: string;
            actorId: string;
        };
        /** @description 批次当前分仓数与分页变动。 */
        StockMovesResponse: {
            list: components["schemas"]["StockMove"][];
            page: number;
            total: number;
            size: number;
            balances: components["schemas"]["WarehouseBalance"][];
        };
        /** @description 原单收退均含给买家核算的运费，实际物流支出和留存件成本缺失时利润待核。 */
        ProfitLine: {
            orderId: string;
            orderNo: string;
            productId: string;
            skuId: string;
            title: string;
            skuLabel: string;
            quantity: number;
            returned: number;
            paidCents: number;
            refundedCents: number;
            freightCents: number;
            shippingCents: number | null;
            costCents: number | null;
            profitCents: number | null;
            unitCents: number | null;
            revision: number;
            /** Format: date-time */
            paidAt: string;
        };
        /** @description 金额汇总基于完整筛选，pending 是待核行数。 */
        ProfitResponse: {
            list: components["schemas"]["ProfitLine"][];
            page: number;
            total: number;
            size: number;
            paidCents: number;
            refundedCents: number;
            freightCents: number;
            shippingCents: number | null;
            costCents: number | null;
            profitCents: number | null;
            pending: number;
        };
        /** @description 手工登记整单物流支出或单一规格的单位成本，单位均为分。 */
        CostUpdate: {
            revision: number;
            reason: string;
            shippingCents?: number;
            skuId?: string;
            unitCents?: number;
        };
        /** @description 固定减免与满减以分计，折扣为应付比例万分数。活动限定日用品，库存限制领取或参与的份数。 */
        CampaignCreate: {
            name: string;
            /** @enum {string} */
            kind: "FIXED" | "PERCENT" | "FULL_REDUCTION";
            thresholdCents: number;
            value: number;
            limit: number;
            /** Format: date-time */
            startsAt: string;
            /** Format: date-time */
            endsAt: string;
        };
        /** @description 按当前修订号暂停或启用活动。 */
        CampaignUpdate: {
            revision: number;
            active: boolean;
        };
        /** @description 仅管理端可查全部领取、占用与核销统计。 */
        CampaignResponse: {
            id: string;
            name: string;
            /** @enum {string} */
            kind: "FIXED" | "PERCENT" | "FULL_REDUCTION";
            thresholdCents: number;
            value: number;
            limit: number;
            /** Format: date-time */
            startsAt: string;
            /** Format: date-time */
            endsAt: string;
            revision: number;
            active: boolean;
            claimed: number;
            reserved: number;
            used: number;
        };
        /** @description 按店分页查看营销活动。 */
        CampaignsResponse: {
            page: number;
            size: number;
            total: number;
            list: components["schemas"]["CampaignResponse"][];
        };
        /** @description 仅本人可查看的活动及可用状态，满减直接选用。 */
        MemberOffer: {
            id: string;
            name: string;
            /** @enum {string} */
            kind: "FIXED" | "PERCENT" | "FULL_REDUCTION";
            thresholdCents: number;
            value: number;
            /** Format: date-time */
            startsAt: string;
            /** Format: date-time */
            endsAt: string;
            /** @enum {string} */
            status: "AVAILABLE" | "CLAIMED" | "RESERVED" | "USED" | "ENDED";
        };
        /** @description 当前门店会员及日用品实付累计积分，不包含姓名、手机号和地址。 */
        MembershipResponse: {
            joined: boolean;
            points: number;
            offers: components["schemas"]["MemberOffer"][];
        };
        /** @description 加入、退出与领取指定活动券。 */
        MembershipUpdate: {
            /** @enum {string} */
            action: "JOIN" | "LEAVE" | "CLAIM";
            campaignId?: string;
        };
        /** @description 必须核对已保存的页面和当前装修修订号。 */
        PreviewCreate: {
            pageId: number;
            revision: number;
        };
        /** @description 本店可撤销的短时预览，code 为不超过 32 位的随机场景码。 */
        PreviewResponse: {
            id: string;
            code: string;
            /** Format: date-time */
            expiresAt: string;
        };
        /** @description 仅供原签发操作员在本次窗口显示，不可保存在共享缓存或审计记录。 */
        PreviewImageResponse: {
            /** @description 经核验的 JPEG Base64，不含 URL 前缀 */
            imageData: string;
            /** Format: date-time */
            expiresAt: string;
        };
        /** @description 仅经请求体传输场景码，不授予买家或运营身份。 */
        PreviewOpen: {
            code: string;
        };
        /** @description 只允许随包公开素材和已编译的站内动作，不接收自定义文案和 URL。 */
        StoreBanner: {
            /** @enum {string} */
            art: "RITUAL" | "CARE" | "HEALTH";
            /** @enum {string} */
            target: "DAILY" | "CATALOG" | "GUIDE";
        };
        /** @description 组件编号仅在当前页面内唯一。各类型只接受对应字段，版本不匹配时不可发布。 */
        StoreBlock: {
            id: number;
            /** @enum {string} */
            type: "SEARCH";
            /** @enum {integer} */
            version: 1;
            /** @enum {string} */
            preset: "PLAIN" | "TINT";
            /** @enum {string} */
            hint: "PRODUCT" | "KEYWORD";
        } | {
            id: number;
            /** @enum {string} */
            type: "CAROUSEL";
            /** @enum {integer} */
            version: 1;
            /** @enum {string} */
            preset: "PLAIN" | "TINT";
            slides: components["schemas"]["StoreBanner"][];
            /** @enum {integer} */
            intervalMs: 3000 | 5000 | 8000;
        } | {
            id: number;
            /** @enum {string} */
            type: "PRODUCT_GRID";
            /** @enum {integer} */
            version: 1;
            /** @enum {string} */
            preset: "PLAIN" | "TINT";
            /** @enum {string} */
            source: "FEATURED" | "DAILY";
            /** @enum {integer} */
            count: 2 | 4 | 6 | 8;
            /** @enum {integer} */
            columns: 1 | 2;
        } | {
            id: number;
            /** @enum {string} */
            type: "IMAGE_AD";
            /** @enum {integer} */
            version: 1;
            /** @enum {string} */
            preset: "PLAIN" | "TINT";
            banner: components["schemas"]["StoreBanner"];
        } | {
            id: number;
            /** @enum {string} */
            type: "SPACER";
            /** @enum {integer} */
            version: 1;
            /** @enum {string} */
            preset: "PLAIN" | "TINT";
            /** @enum {string} */
            size: "SMALL" | "MEDIUM" | "LARGE";
        } | {
            id: number;
            /** @enum {string} */
            type: "CATEGORY_NAV";
            /** @enum {integer} */
            version: 1;
            /** @enum {string} */
            preset: "PLAIN" | "TINT";
            /** @enum {integer} */
            columns: 2 | 4;
        } | {
            id: number;
            /** @enum {string} */
            type: "PRODUCT_ROW";
            /** @enum {integer} */
            version: 1;
            /** @enum {string} */
            preset: "PLAIN" | "TINT";
            /** @enum {string} */
            source: "FEATURED" | "DAILY";
            /** @enum {integer} */
            count: 2 | 4 | 6 | 8;
        } | {
            id: number;
            /** @enum {string} */
            type: "COUPONS";
            /** @enum {integer} */
            version: 1;
            /** @enum {string} */
            preset: "PLAIN" | "TINT";
        } | {
            id: number;
            /** @enum {string} */
            type: "NOTICE";
            /** @enum {integer} */
            version: 1;
            /** @enum {string} */
            preset: "PLAIN" | "TINT";
            text: string;
        } | {
            id: number;
            /** @enum {string} */
            type: "RICH_TEXT";
            /** @enum {integer} */
            version: 1;
            /** @enum {string} */
            preset: "PLAIN" | "TINT";
            text: string;
            /** @enum {string} */
            align: "LEFT" | "CENTER";
            emphasis: boolean;
        } | {
            id: number;
            /** @enum {string} */
            type: "ARTWORK_AD";
            /** @enum {integer} */
            version: 1;
            /** @enum {string} */
            preset: "PLAIN" | "TINT";
            imageKey: string;
            /** @enum {string} */
            target: "DAILY" | "CATALOG" | "GUIDE";
        };
        /** @description 最多 20 个区块，编号不能重复，搜索最多 1 个，商品网格最多 3 个。草稿可空，发布需至少一个非空白组件。 */
        StoreLayout: components["schemas"]["StoreBlock"][];
        StoreDraft: {
            pageId: number;
            name: string;
            components: components["schemas"]["StoreLayout"];
        };
        /** @description 版本取发布生效时的修订号，只下发中性布局，不暴露草稿名称与人员。 */
        StoreHome: {
            /**
             * Format: date-time
             * @description 仅限时预览返回。到期必须撤下预览内容。
             */
            previewExpiresAt?: string;
            pageId: number;
            revision: number;
            components: components["schemas"]["StoreLayout"];
            /** @description 仅展示时返回本店有效的日用广告图片。不得写进草稿或布局导出文件。 */
            artworks?: components["schemas"]["ArtworkResponse"][];
        };
        StorePagesResponse: {
            revision: number;
            pages: components["schemas"]["StoreDraft"][];
            published: components["schemas"]["StoreHome"] | null;
            previous: components["schemas"]["StoreHome"] | null;
        };
        /** @description CREATE 传名称和组件。SAVE 另传页面编号。PUBLISH 与 DELETE 只附页面编号。WITHDRAW 和 RESTORE 只传动作与修订号。 */
        StorePagesUpdate: {
            revision: number;
            /** @enum {string} */
            action: "CREATE" | "SAVE" | "PUBLISH" | "DELETE" | "WITHDRAW" | "RESTORE";
            pageId?: number;
            name?: string;
            components?: components["schemas"]["StoreLayout"];
        };
        /** @description 公开能力为服务端裁剪后的有效值。药学人员离岗须明示，已售订单仍可办理服务。 */
        ShopResponse: {
            home?: components["schemas"]["StoreHome"] | null;
            code: string;
            name: string;
            privateEnabled: boolean;
            otcEnabled: boolean;
            pharmacistOnDuty: boolean;
            customerPhone: string;
            pharmacyNotice: string;
            qualification: string;
            paymentMode: components["schemas"]["PaymentMode"];
            revision: number;
            privateUntil?: string | null;
            otcUntil?: string | null;
        };
        AgeConfirmationCreate: {
            /** @enum {boolean} */
            confirmed: true;
        };
        /** @description 仅本店当次成人专区声明，短时放内存，不能替代登录或法定实名核验。 */
        AgePassResponse: {
            agePass: string;
            /** Format: date-time */
            expiresAt: string;
        };
        /** @description WECHAT 使用 wx.login 临时凭证。LOCAL 仅显式本机演示使用随机的设备标识。 */
        SessionCreate: {
            /** @enum {string} */
            mode: "WECHAT" | "LOCAL";
            code: string;
        };
        AdminSessionCreate: {
            username: string;
            password: string;
        };
        /** @description 独立业务会话，不返回第三方身份凭据。 */
        SessionResponse: {
            accessToken: string;
            /** Format: date-time */
            expiresAt: string;
            /** @enum {string} */
            role: "BUYER" | "ADMIN";
        };
        ResultResponse: {
            ok: boolean;
        };
        /** @description imageKey 是素材标识。仅使用本店规范化图片或已知随包素材，不解析成链接。 */
        ProductSummary: {
            /** @description 本店规范化 JPEG 的 Base64，随包素材省略或为空 */
            imageData?: string;
            id: string;
            department: components["schemas"]["Department"];
            title: string;
            subtitle: string;
            imageKey: string;
            /** @description 人民币整数分。 */
            priceCents: number;
            available: boolean;
            categoryId?: string;
        };
        Sku: {
            id: string;
            label: string;
            /** @description 人民币整数分。 */
            priceCents: number;
            availableStock: number;
        };
        /** @description 商品资料与风险提示由商家审核。非药品的专属字段为空串。演示药品不可当作有效批准资料。 */
        ProductResponse: {
            imageData?: string;
            id: string;
            department: components["schemas"]["Department"];
            title: string;
            subtitle: string;
            imageKey: string;
            /** @description 人民币整数分。 */
            priceCents: number;
            available: boolean;
            description: string;
            warning: string;
            approvalNo: string;
            manufacturer: string;
            instructions: string;
            returnPolicy: string;
            maxPerOrder: number;
            skus: components["schemas"]["Sku"][];
            categoryId?: string;
        };
        LineInput: {
            skuId: string;
            quantity: number;
        };
        /** @description ADD 在现有数量上累加，SET 指定绝对数量。重复意图重放不得二次累加。 */
        CartItemUpdate: {
            /** @enum {string} */
            mode: "ADD" | "SET";
            quantity: number;
        };
        /** @description 受限行仅保留删除所需引用与数量。标题、图片等置空，价格库存置零，blockedReason 给出不泄露明细的解释。 */
        CartLine: {
            imageData?: string;
            skuId: string;
            quantity: number;
            productId: string;
            title: string;
            skuLabel: string;
            department: components["schemas"]["Department"];
            imageKey: string;
            /** @description 人民币整数分。 */
            priceCents: number;
            availableStock: number;
            maxPerOrder: number;
            blockedReason: string;
        };
        CartResponse: {
            items: components["schemas"]["CartLine"][];
        };
        /** @description 仅用于本单配送，不能自动绑定登录手机号。 */
        Address: {
            name: string;
            phone: string;
            province: string;
            city: string;
            district: string;
            detail: string;
        };
        AddressResponse: {
            id: string;
            name: string;
            phone: string;
            province: string;
            city: string;
            district: string;
            detail: string;
            isDefault: boolean;
        };
        AddressUpdate: {
            name: string;
            phone: string;
            province: string;
            city: string;
            district: string;
            detail: string;
            isDefault: boolean;
        };
        AddressListResponse: {
            items: components["schemas"]["AddressResponse"][];
        };
        /** @description 每个 SKU 只允许出现一次。服务端按地区和履约组重新计费。 */
        QuoteCreate: {
            /** @description 本人主动选择的一项活动，省略时原价结算 */
            campaignId?: string;
            items: components["schemas"]["LineInput"][];
            province: string;
        };
        OrderLine: {
            /** @description 整行优惠分值，按原单摊分，省略时为零 */
            discountCents?: number;
            imageData?: string;
            /** @description 该行当前可申请的件数 */
            returnableQuantity?: number;
            productId: string;
            skuId: string;
            title: string;
            skuLabel: string;
            imageKey: string;
            department: components["schemas"]["Department"];
            /** @description 人民币整数分。 */
            priceCents: number;
            quantity: number;
            weightGrams?: number;
            returnPolicy?: string;
        };
        DeliveryGroup: {
            department: components["schemas"]["Department"];
            packaging: string;
            /** @description 人民币整数分。 */
            freightCents: number;
            items: components["schemas"]["OrderLine"][];
        };
        /** @description 报价绑定身份、店铺、商品与数量、配送地区、金额及规则版本，提交前重新检查。 */
        QuoteResponse: {
            /** @description 已从商品小计中扣除的优惠分值 */
            discountCents?: number;
            groups: components["schemas"]["DeliveryGroup"][];
            /** @description 人民币整数分。 */
            subtotalCents: number;
            /** @description 人民币整数分。 */
            freightCents: number;
            /** @description 人民币整数分。 */
            totalCents: number;
            quoteToken: string;
            /** Format: date-time */
            expiresAt: string;
            requiresPrivateConsent: boolean;
            requiresOtcConsent: boolean;
        };
        /** @description 逐类目确认适用限制。直接购买不清除购物车，从购物车下单只消耗已选数量。 */
        OrderCreate: {
            /** @description 必须与报价时选择的活动一致 */
            campaignId?: string;
            items: components["schemas"]["LineInput"][];
            address: components["schemas"]["Address"];
            quoteToken: string;
            /** @description 人民币整数分。 */
            totalCents: number;
            privateConsent: boolean;
            otcConsent: boolean;
            fromCart: boolean;
        };
        /** @description 订单列表始终隐藏品名、缩略图、收货电话和地址。 */
        OrderSummary: {
            refundedCents?: number;
            id: string;
            orderNo: string;
            status: components["schemas"]["OrderStatus"];
            paymentStatus: components["schemas"]["PaymentStatus"];
            /** @description 人民币整数分。 */
            totalCents: number;
            itemCount: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            expiresAt: string;
        };
        Shipment: {
            department: components["schemas"]["Department"];
            carrier: string;
            trackingNo: string;
        };
        /** @description 逐个履约组登记物流。全组齐全且资格与批次有效才允许一次出库。 */
        ShipmentCreate: {
            shipments: components["schemas"]["Shipment"][];
        };
        /** @description 未交运整单退款仍用 REFUND。已发货或已收货需显式 returnRequested=true 申请退回，携带 returnQuantity 时只退指定规格。质量反馈独立受理。 */
        TicketCreate: {
            /** @description 交运后只退所选规格的件数。省略时仍按原整退流程处理 */
            returnQuantity?: number;
            skuId: string;
            kind: components["schemas"]["TicketKind"];
            description: string;
            returnRequested?: boolean;
        };
        TicketResponse: {
            returnQuantity?: number;
            /** @description 服务端按原单计算的退款申请金额，到账以核实状态为准 */
            refundCents?: number;
            /** @description 仅该工单的渠道退款已成功核实 */
            refundVerified?: boolean;
            id: string;
            orderId: string;
            skuId: string;
            kind: components["schemas"]["TicketKind"];
            status: components["schemas"]["TicketStatus"];
            description: string;
            reply: string;
            /** Format: date-time */
            createdAt: string;
            inspection?: components["schemas"]["ReturnReceiptResponse"] | null;
            returnRequested?: boolean;
        };
        /** @description 售后答复与资金退回独立。未交运的整单退款走原程序，已交运订单整退或按件退款均需要本店仓配完成原批次验收，退回实物另行隔离或复入。 */
        TicketUpdate: {
            /** @enum {string} */
            action: "RESOLVE" | "REJECT" | "REFUND";
            reply: string;
        };
        /** @description 订单归属鉴权后展示。receiverSummary 脱敏。商户支付单号仅供有权调确认收货组件的用户。受限明细需额外确认。 */
        OrderResponse: {
            refundedCents?: number;
            id: string;
            orderNo: string;
            status: components["schemas"]["OrderStatus"];
            paymentStatus: components["schemas"]["PaymentStatus"];
            /** @description 人民币整数分。 */
            totalCents: number;
            itemCount: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            expiresAt: string;
            groups: components["schemas"]["DeliveryGroup"][];
            /** @description 人民币整数分。 */
            subtotalCents: number;
            /** @description 人民币整数分。 */
            freightCents: number;
            receiverSummary: string;
            shipments: components["schemas"]["Shipment"][];
            tickets: components["schemas"]["TicketResponse"][];
            canPay: boolean;
            canCancel: boolean;
            canConfirm: boolean;
            canRequestService: boolean;
            holdReason: string;
            /** @enum {string} */
            receiptMode: "LOCAL" | "WECHAT" | "DISABLED";
            merchantTradeNo: string;
            /** @enum {string} */
            shippingSync: "NOT_REQUIRED" | "PENDING" | "SYNCED" | "FAILED";
        };
        WechatPaymentArgs: {
            timeStamp: string;
            nonceStr: string;
            package: string;
            /** @enum {string} */
            signType: "RSA";
            paySign: string;
        };
        /** @description 真实支付只用服务端签名参数。客户端调起结果不能直接改变订单状态。 */
        PaymentResponse: {
            orderId: string;
            paymentId: string;
            mode: components["schemas"]["PaymentMode"];
            status: components["schemas"]["PaymentStatus"];
            wechat: components["schemas"]["WechatPaymentArgs"] | null;
        };
        /** @description 仅本机模拟。成功、取消、延迟三种结果可复现，真实模式不注册该路由。 */
        LocalPaymentUpdate: {
            /** @enum {string} */
            outcome: "SUCCESS" | "CANCEL" | "PENDING";
        };
        /** @description 店铺级经营开关，不得高于部署时核定的经营范围。版本冲突需刷新。 */
        StoreSettings: {
            privateEnabled: boolean;
            otcEnabled: boolean;
            pharmacistOnDuty: boolean;
            revision: number;
        };
        AdminSettingsResponse: {
            home?: components["schemas"]["StoreHome"] | null;
            privateEnabled: boolean;
            otcEnabled: boolean;
            pharmacistOnDuty: boolean;
            revision: number;
            privateAllowed: boolean;
            otcAllowed: boolean;
            name: string;
            code: string;
            paymentMode: components["schemas"]["PaymentMode"];
            qualification: string;
            customerPhone: string;
            pharmacyNotice: string;
            privateUntil?: string | null;
            otcUntil?: string | null;
        };
        /** @description 同一库存批次的在库与锁定数量，召回或过期后不能参与可售计算。 */
        StockBatch: {
            id: string;
            lotNo: string;
            /** Format: date */
            expiresOn: string;
            physical: number;
            locked: number;
            recalled: boolean;
        };
        AdminSku: {
            id: string;
            label: string;
            /** @description 人民币整数分。 */
            priceCents: number;
            availableStock: number;
            batches: components["schemas"]["StockBatch"][];
            weightGrams?: number;
            lowStockThreshold?: number;
        };
        AdminProductResponse: {
            imageData?: string;
            id: string;
            department: components["schemas"]["Department"];
            title: string;
            subtitle: string;
            imageKey: string;
            /** @description 人民币整数分。 */
            priceCents: number;
            available: boolean;
            description: string;
            warning: string;
            approvalNo: string;
            manufacturer: string;
            instructions: string;
            returnPolicy: string;
            maxPerOrder: number;
            published: boolean;
            revision: number;
            skus: components["schemas"]["AdminSku"][];
            categoryId?: string;
            archived?: boolean;
            requiresOtherReviewer?: boolean;
        };
        /** @description 修改上架状态。发布重新校验资质、资料和店铺范围。 */
        ProductUpdate: {
            revision: number;
            published: boolean;
        };
        /** @description 登记新批次，批号重复不能静默累加。 */
        StockCreate: {
            lotNo: string;
            /** Format: date */
            expiresOn: string;
            quantity: number;
        };
        RecallCreate: {
            reason: string;
        };
        /** @description 受影响的已付款、已交付订单均可反查，不披露处方和顾客信息。 */
        RecallResponse: {
            batchId: string;
            affectedOrders: string[];
        };
        /** @description 仅具备仓配权限且满足相应发货条件时返回履约所需的完整收件资料。 */
        AdminOrderResponse: {
            refundedCents?: number;
            id: string;
            orderNo: string;
            status: components["schemas"]["OrderStatus"];
            paymentStatus: components["schemas"]["PaymentStatus"];
            /** @description 人民币整数分。 */
            totalCents: number;
            itemCount: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            expiresAt: string;
            groups: components["schemas"]["DeliveryGroup"][];
            /** @description 人民币整数分。 */
            subtotalCents: number;
            /** @description 人民币整数分。 */
            freightCents: number;
            receiverSummary: string;
            shipments: components["schemas"]["Shipment"][];
            tickets: components["schemas"]["TicketResponse"][];
            canPay: boolean;
            canCancel: boolean;
            canConfirm: boolean;
            canRequestService: boolean;
            holdReason: string;
            /** @enum {string} */
            receiptMode: "LOCAL" | "WECHAT" | "DISABLED";
            merchantTradeNo: string;
            /** @enum {string} */
            shippingSync: "NOT_REQUIRED" | "PENDING" | "SYNCED" | "FAILED";
            deliveryAddress: components["schemas"]["Address"] | null;
            canShip: boolean;
            batchNumbers: string[];
            revision?: number;
            internalNote?: string;
            dispatchLots?: components["schemas"]["DispatchLot"][];
        };
        DashboardResponse: {
            pendingShipment: number;
            openTickets: number;
            lowStock: number;
            /** @description 人民币整数分。 */
            paidCents: number;
            orderCount: number;
            activeProducts: number;
        };
        /** @description 仅保留操作标识、资源引用和追踪号，不记录请求正文或敏感标识。 */
        AuditEntry: {
            id: string;
            action: string;
            resourceId: string;
            /** Format: date-time */
            createdAt: string;
            /** Format: uuid */
            requestId: string;
            operator?: string;
            change?: string;
        };
        ProductsResponse: {
            list: components["schemas"]["ProductSummary"][];
            total: number;
            page: number;
            size: number;
            categories?: components["schemas"]["CategoryResponse"][];
        };
        OrdersResponse: {
            list: components["schemas"]["OrderSummary"][];
            total: number;
            page: number;
            size: number;
        };
        AdminProductsResponse: {
            list: components["schemas"]["AdminProductResponse"][];
            total: number;
            page: number;
            size: number;
        };
        TicketsResponse: {
            list: components["schemas"]["TicketResponse"][];
            total: number;
            page: number;
            size: number;
        };
        AuditResponse: {
            list: components["schemas"]["AuditEntry"][];
            total: number;
            page: number;
            size: number;
        };
        /** @enum {string} */
        StaffRole: "OWNER" | "MANAGER" | "CATALOG" | "REVIEWER" | "WAREHOUSE" | "SUPPORT" | "FINANCE";
        /** @enum {string} */
        Permission: "SUMMARY" | "SETTINGS" | "PROFILE" | "TEAM" | "CATALOG" | "EDIT" | "PUBLISH" | "INVENTORY" | "ORDERS" | "SHIP" | "SERVICE" | "REFUND" | "AUDIT" | "FREIGHT" | "RECONCILE" | "ADJUST" | "RETURNS";
        /** @description 登录后读取本店权限。每次请求由服务端按当前账号重新授权。 */
        AccessResponse: {
            shop: string;
            shopName: string;
            username: string;
            position: components["schemas"]["StaffRole"];
            permissions: components["schemas"]["Permission"][];
        };
        /** @description 仅店主能新增店员，不允许通过业务接口创建店主。 */
        StaffCreate: {
            username: string;
            /**
             * Format: password
             * @description 不超过 72 个 UTF-8 字节，只写入，禁止回显。
             */
            password: string;
            /** @enum {string} */
            position: "MANAGER" | "CATALOG" | "REVIEWER" | "WAREHOUSE" | "SUPPORT" | "FINANCE";
        };
        /** @description 重置密码时同时撤销全部旧会话，不改密时省略 password。 */
        StaffUpdate: {
            revision: number;
            /** @enum {string} */
            position: "MANAGER" | "CATALOG" | "REVIEWER" | "WAREHOUSE" | "SUPPORT" | "FINANCE";
            active: boolean;
            /**
             * Format: password
             * @description 不超过 72 个 UTF-8 字节，只写入，禁止回显。
             */
            password?: string;
        };
        /** @description 仅返回本店运营账号，无买家、口令或微信信息。 */
        StaffResponse: {
            id: string;
            username: string;
            position: components["schemas"]["StaffRole"];
            active: boolean;
            revision: number;
        };
        StaffPageResponse: {
            list: components["schemas"]["StaffResponse"][];
            total: number;
            page: number;
            size: number;
        };
        /** @description 验证旧密码后修改本人密码，同时撤销本人全部会话。 */
        PasswordUpdate: {
            /** Format: password */
            currentPassword: string;
            /**
             * Format: password
             * @description 不超过 72 个 UTF-8 字节，只写入，禁止回显。
             */
            newPassword: string;
        };
        /** @description 店主依据线下核验结果维护。evidence 为内部依据编号，不得放证照原件或私密资料。总许可和分类有效期以较早者为准。 */
        StoreProfileUpdate: {
            revision: number;
            name: string;
            customerPhone: string;
            qualification: string;
            pharmacyNotice: string;
            privateAllowed: boolean;
            otcAllowed: boolean;
            /** Format: date-time */
            licensedUntil: string;
            privateUntil: string | null;
            otcUntil: string | null;
            evidence: string;
        };
        /** @description 本店存档资料。空店和迁移前未登记的资料返回空串，不代填电话、公示或内部依据。既有演示资料无分项日期时采用总有效期。变更仍需完整提交有效资料。 */
        StoreProfileResponse: {
            code: string;
            demonstration: boolean;
            revision: number;
            name: string;
            customerPhone: string;
            qualification: string;
            pharmacyNotice: string;
            privateAllowed: boolean;
            otcAllowed: boolean;
            /** Format: date-time */
            licensedUntil: string;
            privateUntil: string | null;
            otcUntil: string | null;
            evidence: string;
        };
        /** @description 在固定监管类目下设置门店展示分组，同类目下有效名称唯一。 */
        CategoryCreate: {
            name: string;
            department: components["schemas"]["Department"];
            position: number;
        };
        /** @description 停用前需先移走未归档商品。修改名称和顺序不能改变监管属性。 */
        CategoryUpdate: {
            name: string;
            position: number;
            revision: number;
            active: boolean;
        };
        CategoryResponse: {
            id: string;
            name: string;
            department: components["schemas"]["Department"];
            position: number;
            revision: number;
            active: boolean;
        };
        /** @description 按监管类目、显示顺序和内部编号排列的门店分组。每店最多 100 个。 */
        CategoryListResponse: {
            items: components["schemas"]["CategoryResponse"][];
        };
        /** @description 新规格省略 id。金额为分，单件含包装重量为克。历史规格须保留原编号，已入库规格不得移除。 */
        SkuDraft: {
            id?: string;
            label: string;
            priceCents: number;
            weightGrams: number;
            lowStockThreshold: number;
        };
        /** @description 仅新建下架草稿。categoryId 空串表示固定大类下未分组。imageKey 为核准图片的资源键。 */
        ProductCreate: {
            department: components["schemas"]["Department"];
            categoryId: string;
            title: string;
            subtitle: string;
            imageKey: string;
            description: string;
            warning: string;
            approvalNo: string;
            manufacturer: string;
            instructions: string;
            returnPolicy: string;
            maxPerOrder: number;
            skus: components["schemas"]["SkuDraft"][];
        };
        /** @description 只编辑未发布商品，监管类目不可更换。完整提交规格，不能改写历史订单与库存。 */
        ProductDraftUpdate: {
            department: components["schemas"]["Department"];
            categoryId: string;
            title: string;
            subtitle: string;
            imageKey: string;
            description: string;
            warning: string;
            approvalNo: string;
            manufacturer: string;
            instructions: string;
            returnPolicy: string;
            maxPerOrder: number;
            skus: components["schemas"]["SkuDraft"][];
            revision: number;
        };
        /** @description 只归档或恢复下架商品，保留库存、批次、原单和工单引用。 */
        ProductArchiveUpdate: {
            revision: number;
            archived: boolean;
        };
        /** @description 空地区列表表示该类目的缺省规则，同类目省级简称不能重叠。COUNT 按件，WEIGHT 按克，BLOCK 禁止配送，金额为整数分。 */
        FreightRule: {
            department: components["schemas"]["Department"];
            regions: string[];
            /** @enum {string} */
            mode: "COUNT" | "WEIGHT" | "BLOCK";
            firstUnits: number;
            firstCents: number;
            stepUnits: number;
            stepCents: number;
        };
        /** @description 每个类目恰好一条缺省规则。先按地区精确匹配，余量向上取整。变更后旧报价需重新核算。 */
        FreightResponse: {
            revision: number;
            rules: components["schemas"]["FreightRule"][];
        };
        /** @description 每个类目恰好一条缺省规则。先按地区精确匹配，余量向上取整。变更后旧报价需重新核算。 */
        FreightUpdate: {
            revision: number;
            rules: components["schemas"]["FreightRule"][];
        };
        /** @description 库存变化量可为负。召回、待检、隔离未进入可售，另以 quantity 记录涉及件数。订单以内部编号关联。 */
        InventoryEntry: {
            id: string;
            /** Format: date-time */
            createdAt: string;
            productId: string;
            skuId: string;
            title: string;
            skuLabel: string;
            batchId: string;
            lotNo: string;
            /** @enum {string} */
            kind: "RECEIVE" | "RESERVE" | "RELEASE" | "SHIP" | "RECALL" | "RETURN" | "QUARANTINE" | "RESTOCK";
            physicalDelta: number;
            lockedDelta: number;
            physical: number;
            locked: number;
            quantity: number;
            orderId: string;
            /** Format: uuid */
            requestId: string;
        };
        InventoryPageResponse: {
            list: components["schemas"]["InventoryEntry"][];
            total: number;
            page: number;
            size: number;
        };
        ReportDay: {
            /** Format: date */
            day: string;
            orderCount: number;
            paidCents: number;
            refundCents: number;
        };
        ReportProduct: {
            productId: string;
            title: string;
            quantity: number;
            subtotalCents: number;
        };
        /** @description 最近七个东八区自然日含今天，零值补齐。趋势按本地核实时间，排行按期内已付款且未全退的订单快照，不含运费。 */
        ReportResponse: {
            days: components["schemas"]["ReportDay"][];
            products: components["schemas"]["ReportProduct"][];
        };
        /** @description 只执行一个动作。PRICE 仅允许待付款且无在途交易的订单行减价。ADDRESS 仅同配送省份且未发货。NOTE 只记内部文字。CANCEL 只撤销核实未付款的订单。 */
        OrderChange: {
            revision: number;
            /** @enum {string} */
            action: "NOTE" | "CANCEL" | "ADDRESS" | "PRICE";
            reason: string;
            address?: components["schemas"]["Address"];
            skuId?: string;
            priceCents?: number;
        };
        /** @description 按原出库的规格和批次逐条核验。仅密封、合格且仍可售的日用品可复入，其他一律隔离。 */
        ReturnItem: {
            skuId: string;
            lotNo: string;
            quantity: number;
            /** @enum {string} */
            condition: "SEALED" | "DAMAGED" | "OPENED";
            restock: boolean;
        };
        /** @description 按原单完整验收。已出库的实体先核对实收量和批次，不能按退款结果增加可售数。 */
        ReturnInspection: {
            items: components["schemas"]["ReturnItem"][];
            evidence: string;
        };
        /** @description 仅保留已验收数量，验收成功不说明已退款。 */
        ReturnReceiptResponse: {
            id: string;
            ticketId: string;
            /** Format: date-time */
            createdAt: string;
            received: number;
            restocked: number;
            quarantined: number;
        };
        /** @enum {string} */
        FundKind: "CHARGE" | "REFUND";
        /** @description 本店的渠道账单标准行。reference 是商户支付单号或商户退款单号，channelId 是相应渠道流水号。只接受人民币整数分。 */
        StatementLine: {
            kind: components["schemas"]["FundKind"];
            reference: string;
            channelId: string;
            amountCents: number;
        };
        /** @description 本店核实过的收款、原路退款与迟到款退款。只供授权财务对账。 */
        BookEntry: {
            kind: components["schemas"]["FundKind"];
            reference: string;
            channelId: string;
            amountCents: number;
            orderId: string;
            /** Format: date-time */
            recordedAt: string;
            needsReview: boolean;
        };
        BookPageResponse: {
            list: components["schemas"]["BookEntry"][];
            total: number;
            page: number;
            size: number;
        };
        /** @description 导入本店指定日期的完整标准行，一次最多 5000 行。拒绝重复流水，不接收顾客身份或账单正文。 */
        StatementCreate: {
            /** Format: date */
            day: string;
            entries: components["schemas"]["StatementLine"][];
        };
        /** @description 未匹配项不展示其他门店的订单或流水。 */
        FundMismatch: {
            kind: components["schemas"]["FundKind"];
            reference: string;
            /** @enum {string} */
            reason: "LOCAL_ONLY" | "CHANNEL_ONLY" | "AMOUNT" | "CHANNEL_ID" | "REVIEW";
            localCents: number | null;
            channelCents: number | null;
        };
        /** @description 比较结果仅供复核。不得据此直接改写入账、订单、出库或退款状态。 */
        StatementResponse: {
            id: string;
            /** Format: date */
            day: string;
            /** Format: date-time */
            createdAt: string;
            matched: number;
            localCount: number;
            channelCount: number;
            differences: components["schemas"]["FundMismatch"][];
        };
        /** @description 已实际交运的出库分配。仓配人员按原批次逐一核对，不以录入的退款金额反推数量。 */
        DispatchLot: {
            /** @description 原出库批次扣除历次已验收数量的可退上限 */
            returnableQuantity?: number;
            skuId: string;
            lotNo: string;
            quantity: number;
        };
    };
    responses: {
        /** @description 按 HTTP 状态区分校验、鉴权、资源不可用、竞争和上游失败。 */
        Error: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/json": components["schemas"]["ApiError"];
            };
        };
    };
    parameters: {
        /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
        Shop: string;
        /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
        RequestId: string;
        /** @description 当前店铺的临时专区声明。只在内存保存。 */
        Age: string;
        Page: number;
        Size: number;
        /** @description 关键词，仅匹配可见商品，禁止在日志记录。 */
        Query: string;
        Department: components["schemas"]["Department"];
        Status: components["schemas"]["OrderStatus"];
        TicketStatus: components["schemas"]["TicketStatus"];
    };
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type Department = components['schemas']['Department'];
export type OrderStatus = components['schemas']['OrderStatus'];
export type PaymentStatus = components['schemas']['PaymentStatus'];
export type TicketStatus = components['schemas']['TicketStatus'];
export type TicketKind = components['schemas']['TicketKind'];
export type PaymentMode = components['schemas']['PaymentMode'];
export type ApiError = components['schemas']['ApiError'];
export type ArtworkCreate = components['schemas']['ArtworkCreate'];
export type ArtworkResponse = components['schemas']['ArtworkResponse'];
export type ArtworksResponse = components['schemas']['ArtworksResponse'];
export type NotificationUpdate = components['schemas']['NotificationUpdate'];
export type ServiceNotice = components['schemas']['ServiceNotice'];
export type DeliveryState = components['schemas']['DeliveryState'];
export type NotificationsResponse = components['schemas']['NotificationsResponse'];
export type VoucherResponse = components['schemas']['VoucherResponse'];
export type VoucherLine = components['schemas']['VoucherLine'];
export type CareCreate = components['schemas']['CareCreate'];
export type CareRecord = components['schemas']['CareRecord'];
export type OrderCareResponse = components['schemas']['OrderCareResponse'];
export type Warehouse = components['schemas']['Warehouse'];
export type Supplier = components['schemas']['Supplier'];
export type SupplyResponse = components['schemas']['SupplyResponse'];
export type SupplyUpdate = components['schemas']['SupplyUpdate'];
export type PurchaseCreate = components['schemas']['PurchaseCreate'];
export type PurchaseResponse = components['schemas']['PurchaseResponse'];
export type PurchaseUpdate = components['schemas']['PurchaseUpdate'];
export type PurchasesResponse = components['schemas']['PurchasesResponse'];
export type WarehouseBalance = components['schemas']['WarehouseBalance'];
export type StockMoveCreate = components['schemas']['StockMoveCreate'];
export type StockMove = components['schemas']['StockMove'];
export type StockMovesResponse = components['schemas']['StockMovesResponse'];
export type ProfitLine = components['schemas']['ProfitLine'];
export type ProfitResponse = components['schemas']['ProfitResponse'];
export type CostUpdate = components['schemas']['CostUpdate'];
export type CampaignCreate = components['schemas']['CampaignCreate'];
export type CampaignUpdate = components['schemas']['CampaignUpdate'];
export type CampaignResponse = components['schemas']['CampaignResponse'];
export type CampaignsResponse = components['schemas']['CampaignsResponse'];
export type MemberOffer = components['schemas']['MemberOffer'];
export type MembershipResponse = components['schemas']['MembershipResponse'];
export type MembershipUpdate = components['schemas']['MembershipUpdate'];
export type PreviewCreate = components['schemas']['PreviewCreate'];
export type PreviewResponse = components['schemas']['PreviewResponse'];
export type PreviewImageResponse = components['schemas']['PreviewImageResponse'];
export type PreviewOpen = components['schemas']['PreviewOpen'];
export type StoreBanner = components['schemas']['StoreBanner'];
export type StoreBlock = components['schemas']['StoreBlock'];
export type StoreLayout = components['schemas']['StoreLayout'];
export type StoreDraft = components['schemas']['StoreDraft'];
export type StoreHome = components['schemas']['StoreHome'];
export type StorePagesResponse = components['schemas']['StorePagesResponse'];
export type StorePagesUpdate = components['schemas']['StorePagesUpdate'];
export type ShopResponse = components['schemas']['ShopResponse'];
export type AgeConfirmationCreate = components['schemas']['AgeConfirmationCreate'];
export type AgePassResponse = components['schemas']['AgePassResponse'];
export type SessionCreate = components['schemas']['SessionCreate'];
export type AdminSessionCreate = components['schemas']['AdminSessionCreate'];
export type SessionResponse = components['schemas']['SessionResponse'];
export type ResultResponse = components['schemas']['ResultResponse'];
export type ProductSummary = components['schemas']['ProductSummary'];
export type Sku = components['schemas']['Sku'];
export type ProductResponse = components['schemas']['ProductResponse'];
export type LineInput = components['schemas']['LineInput'];
export type CartItemUpdate = components['schemas']['CartItemUpdate'];
export type CartLine = components['schemas']['CartLine'];
export type CartResponse = components['schemas']['CartResponse'];
export type Address = components['schemas']['Address'];
export type AddressResponse = components['schemas']['AddressResponse'];
export type AddressUpdate = components['schemas']['AddressUpdate'];
export type AddressListResponse = components['schemas']['AddressListResponse'];
export type QuoteCreate = components['schemas']['QuoteCreate'];
export type OrderLine = components['schemas']['OrderLine'];
export type DeliveryGroup = components['schemas']['DeliveryGroup'];
export type QuoteResponse = components['schemas']['QuoteResponse'];
export type OrderCreate = components['schemas']['OrderCreate'];
export type OrderSummary = components['schemas']['OrderSummary'];
export type Shipment = components['schemas']['Shipment'];
export type ShipmentCreate = components['schemas']['ShipmentCreate'];
export type TicketCreate = components['schemas']['TicketCreate'];
export type TicketResponse = components['schemas']['TicketResponse'];
export type TicketUpdate = components['schemas']['TicketUpdate'];
export type OrderResponse = components['schemas']['OrderResponse'];
export type WechatPaymentArgs = components['schemas']['WechatPaymentArgs'];
export type PaymentResponse = components['schemas']['PaymentResponse'];
export type LocalPaymentUpdate = components['schemas']['LocalPaymentUpdate'];
export type StoreSettings = components['schemas']['StoreSettings'];
export type AdminSettingsResponse = components['schemas']['AdminSettingsResponse'];
export type StockBatch = components['schemas']['StockBatch'];
export type AdminSku = components['schemas']['AdminSku'];
export type AdminProductResponse = components['schemas']['AdminProductResponse'];
export type ProductUpdate = components['schemas']['ProductUpdate'];
export type StockCreate = components['schemas']['StockCreate'];
export type RecallCreate = components['schemas']['RecallCreate'];
export type RecallResponse = components['schemas']['RecallResponse'];
export type AdminOrderResponse = components['schemas']['AdminOrderResponse'];
export type DashboardResponse = components['schemas']['DashboardResponse'];
export type AuditEntry = components['schemas']['AuditEntry'];
export type ProductsResponse = components['schemas']['ProductsResponse'];
export type OrdersResponse = components['schemas']['OrdersResponse'];
export type AdminProductsResponse = components['schemas']['AdminProductsResponse'];
export type TicketsResponse = components['schemas']['TicketsResponse'];
export type AuditResponse = components['schemas']['AuditResponse'];
export type StaffRole = components['schemas']['StaffRole'];
export type Permission = components['schemas']['Permission'];
export type AccessResponse = components['schemas']['AccessResponse'];
export type StaffCreate = components['schemas']['StaffCreate'];
export type StaffUpdate = components['schemas']['StaffUpdate'];
export type StaffResponse = components['schemas']['StaffResponse'];
export type StaffPageResponse = components['schemas']['StaffPageResponse'];
export type PasswordUpdate = components['schemas']['PasswordUpdate'];
export type StoreProfileUpdate = components['schemas']['StoreProfileUpdate'];
export type StoreProfileResponse = components['schemas']['StoreProfileResponse'];
export type CategoryCreate = components['schemas']['CategoryCreate'];
export type CategoryUpdate = components['schemas']['CategoryUpdate'];
export type CategoryResponse = components['schemas']['CategoryResponse'];
export type CategoryListResponse = components['schemas']['CategoryListResponse'];
export type SkuDraft = components['schemas']['SkuDraft'];
export type ProductCreate = components['schemas']['ProductCreate'];
export type ProductDraftUpdate = components['schemas']['ProductDraftUpdate'];
export type ProductArchiveUpdate = components['schemas']['ProductArchiveUpdate'];
export type FreightRule = components['schemas']['FreightRule'];
export type FreightResponse = components['schemas']['FreightResponse'];
export type FreightUpdate = components['schemas']['FreightUpdate'];
export type InventoryEntry = components['schemas']['InventoryEntry'];
export type InventoryPageResponse = components['schemas']['InventoryPageResponse'];
export type ReportDay = components['schemas']['ReportDay'];
export type ReportProduct = components['schemas']['ReportProduct'];
export type ReportResponse = components['schemas']['ReportResponse'];
export type OrderChange = components['schemas']['OrderChange'];
export type ReturnItem = components['schemas']['ReturnItem'];
export type ReturnInspection = components['schemas']['ReturnInspection'];
export type ReturnReceiptResponse = components['schemas']['ReturnReceiptResponse'];
export type FundKind = components['schemas']['FundKind'];
export type StatementLine = components['schemas']['StatementLine'];
export type BookEntry = components['schemas']['BookEntry'];
export type BookPageResponse = components['schemas']['BookPageResponse'];
export type StatementCreate = components['schemas']['StatementCreate'];
export type FundMismatch = components['schemas']['FundMismatch'];
export type StatementResponse = components['schemas']['StatementResponse'];
export type DispatchLot = components['schemas']['DispatchLot'];
export type ResponseError = components['responses']['Error'];
export type ParameterShop = components['parameters']['Shop'];
export type ParameterRequestId = components['parameters']['RequestId'];
export type ParameterAge = components['parameters']['Age'];
export type ParameterPage = components['parameters']['Page'];
export type ParameterSize = components['parameters']['Size'];
export type ParameterQuery = components['parameters']['Query'];
export type ParameterDepartment = components['parameters']['Department'];
export type ParameterStatus = components['parameters']['Status'];
export type ParameterTicketStatus = components['parameters']['TicketStatus'];
export type $defs = Record<string, never>;
export interface operations {
    getShop: {
        parameters: {
            query?: never;
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["ShopResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    confirmAge: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AgeConfirmationCreate"];
            };
        };
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["AgePassResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    login: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SessionCreate"];
            };
        };
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["SessionResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    adminLogin: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AdminSessionCreate"];
            };
        };
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["SessionResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    logout: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["ResultResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    listProducts: {
        parameters: {
            query?: {
                page?: components["parameters"]["Page"];
                size?: components["parameters"]["Size"];
                department?: components["parameters"]["Department"];
                /** @description 关键词，仅匹配可见商品，禁止在日志记录。 */
                q?: components["parameters"]["Query"];
                /** @description 当前页已验证且仍在内存的日用品上传图键，以英文逗号分隔，最多 12 个。仅当前可见日用品的相同键可返回空 imageData。省略则沿用原行为。 */
                knownImages?: string;
                categoryId?: string;
            };
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 当前店铺的临时专区声明。只在内存保存。 */
                "X-Age-Pass"?: components["parameters"]["Age"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["ProductsResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getProduct: {
        parameters: {
            query?: never;
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 当前店铺的临时专区声明。只在内存保存。 */
                "X-Age-Pass"?: components["parameters"]["Age"];
            };
            path: {
                productId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["ProductResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getCart: {
        parameters: {
            query?: never;
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 当前店铺的临时专区声明。只在内存保存。 */
                "X-Age-Pass"?: components["parameters"]["Age"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["CartResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    setCartItem: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
                /** @description 当前店铺的临时专区声明。只在内存保存。 */
                "X-Age-Pass"?: components["parameters"]["Age"];
            };
            path: {
                skuId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CartItemUpdate"];
            };
        };
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["CartResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    deleteCartItem: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
                /** @description 当前店铺的临时专区声明。只在内存保存。 */
                "X-Age-Pass"?: components["parameters"]["Age"];
            };
            path: {
                skuId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["CartResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    listAddresses: {
        parameters: {
            query?: never;
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["AddressListResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    createAddress: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AddressUpdate"];
            };
        };
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["AddressResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    updateAddress: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path: {
                addressId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AddressUpdate"];
            };
        };
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["AddressResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    deleteAddress: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path: {
                addressId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["ResultResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    createQuote: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
                /** @description 当前店铺的临时专区声明。只在内存保存。 */
                "X-Age-Pass"?: components["parameters"]["Age"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["QuoteCreate"];
            };
        };
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["QuoteResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    listOrders: {
        parameters: {
            query?: {
                page?: components["parameters"]["Page"];
                size?: components["parameters"]["Size"];
                status?: components["parameters"]["Status"];
            };
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["OrdersResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    createOrder: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
                /** @description 当前店铺的临时专区声明。只在内存保存。 */
                "X-Age-Pass"?: components["parameters"]["Age"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["OrderCreate"];
            };
        };
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["OrderResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getOrder: {
        parameters: {
            query?: never;
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 当前店铺的临时专区声明。只在内存保存。 */
                "X-Age-Pass"?: components["parameters"]["Age"];
            };
            path: {
                orderId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["OrderResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    cancelOrder: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
                /** @description 当前店铺的临时专区声明。只在内存保存。 */
                "X-Age-Pass"?: components["parameters"]["Age"];
            };
            path: {
                orderId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["OrderResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    startPayment: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
                /** @description 当前店铺的临时专区声明。只在内存保存。 */
                "X-Age-Pass"?: components["parameters"]["Age"];
            };
            path: {
                orderId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["PaymentResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    checkPayment: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
                /** @description 当前店铺的临时专区声明。只在内存保存。 */
                "X-Age-Pass"?: components["parameters"]["Age"];
            };
            path: {
                orderId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["OrderResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    simulatePayment: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
                /** @description 当前店铺的临时专区声明。只在内存保存。 */
                "X-Age-Pass"?: components["parameters"]["Age"];
            };
            path: {
                paymentId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["LocalPaymentUpdate"];
            };
        };
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["OrderResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    confirmReceipt: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
                /** @description 当前店铺的临时专区声明。只在内存保存。 */
                "X-Age-Pass"?: components["parameters"]["Age"];
            };
            path: {
                orderId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["OrderResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    createTicket: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
                /** @description 当前店铺的临时专区声明。只在内存保存。 */
                "X-Age-Pass"?: components["parameters"]["Age"];
            };
            path: {
                orderId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["TicketCreate"];
            };
        };
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["TicketResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getSummary: {
        parameters: {
            query?: never;
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["DashboardResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getSettings: {
        parameters: {
            query?: never;
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["AdminSettingsResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    updateSettings: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["StoreSettings"];
            };
        };
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["AdminSettingsResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    listAdminProducts: {
        parameters: {
            query?: {
                page?: components["parameters"]["Page"];
                size?: components["parameters"]["Size"];
                department?: components["parameters"]["Department"];
                /** @description 关键词，仅匹配可见商品，禁止在日志记录。 */
                q?: components["parameters"]["Query"];
                categoryId?: string;
                archived?: boolean;
                lowStock?: boolean;
            };
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["AdminProductsResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    createProduct: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ProductCreate"];
            };
        };
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["AdminProductResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    updateProduct: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path: {
                productId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ProductUpdate"];
            };
        };
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["AdminProductResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    addBatch: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path: {
                skuId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["StockCreate"];
            };
        };
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["AdminProductResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    recallBatch: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path: {
                batchId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RecallCreate"];
            };
        };
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["RecallResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    listAdminOrders: {
        parameters: {
            query?: {
                page?: components["parameters"]["Page"];
                size?: components["parameters"]["Size"];
                status?: components["parameters"]["Status"];
            };
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["OrdersResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getAdminOrder: {
        parameters: {
            query?: never;
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
            };
            path: {
                orderId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["AdminOrderResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    shipOrder: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path: {
                orderId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ShipmentCreate"];
            };
        };
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["AdminOrderResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    checkShipping: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path: {
                orderId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["AdminOrderResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    listTickets: {
        parameters: {
            query?: {
                page?: components["parameters"]["Page"];
                size?: components["parameters"]["Size"];
                status?: components["parameters"]["TicketStatus"];
            };
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["TicketsResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    replyTicket: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path: {
                ticketId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["TicketUpdate"];
            };
        };
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["TicketResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    listAudit: {
        parameters: {
            query?: {
                page?: components["parameters"]["Page"];
                size?: components["parameters"]["Size"];
            };
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["AuditResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    wechatCallback: {
        parameters: {
            query?: never;
            header: {
                "Wechatpay-Timestamp": string;
                "Wechatpay-Nonce": string;
                "Wechatpay-Signature": string;
                "Wechatpay-Serial": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    [key: string]: unknown;
                };
            };
        };
        responses: {
            /** @description 已确认，按微信支付协议应答。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description 未接受通知，不改变支付及库存。 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    getAccess: {
        parameters: {
            query?: never;
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["AccessResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    listStaff: {
        parameters: {
            query?: {
                page?: components["parameters"]["Page"];
                size?: components["parameters"]["Size"];
            };
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["StaffPageResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    createStaff: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["StaffCreate"];
            };
        };
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["StaffResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    updateStaff: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path: {
                staffId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["StaffUpdate"];
            };
        };
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["StaffResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    changePassword: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PasswordUpdate"];
            };
        };
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["ResultResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getStoreProfile: {
        parameters: {
            query?: never;
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["StoreProfileResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    updateStoreProfile: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["StoreProfileUpdate"];
            };
        };
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["StoreProfileResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    listAdminCategories: {
        parameters: {
            query?: never;
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["CategoryListResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    createCategory: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CategoryCreate"];
            };
        };
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["CategoryResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    updateCategory: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path: {
                categoryId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CategoryUpdate"];
            };
        };
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["CategoryResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    updateProductDraft: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path: {
                productId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ProductDraftUpdate"];
            };
        };
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["AdminProductResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    archiveProduct: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path: {
                productId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ProductArchiveUpdate"];
            };
        };
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["AdminProductResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getStorePages: {
        parameters: {
            query?: never;
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 只有获准的店主或店长可见，页面名称仅限管理端。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["StorePagesResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    updateStorePages: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["StorePagesUpdate"];
            };
        };
        responses: {
            /** @description 当前店铺最新装修状态。同一意图重试不重复写入。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["StorePagesResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getSupply: {
        parameters: {
            query?: never;
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 查看本店仓库与获准的供应商资料 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["SupplyResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    updateSupply: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SupplyUpdate"];
            };
        };
        responses: {
            /** @description 新建或按修订更新供应商或仓库 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["SupplyResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    listPurchases: {
        parameters: {
            query?: {
                page?: components["parameters"]["Page"];
                size?: components["parameters"]["Size"];
            };
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 查询本店采购单 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["PurchasesResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    createPurchase: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PurchaseCreate"];
            };
        };
        responses: {
            /** @description 按本店供应商与规格建立待收货采购单 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["PurchaseResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    updatePurchase: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path: {
                purchaseId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PurchaseUpdate"];
            };
        };
        responses: {
            /** @description 核验采购修订后收货、取消或退回 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["PurchaseResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    listStockMoves: {
        parameters: {
            query: {
                page?: components["parameters"]["Page"];
                size?: components["parameters"]["Size"];
                batchId: string;
            };
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 查看本店批次分仓余额和流水 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["StockMovesResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    createStockMove: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["StockMoveCreate"];
            };
        };
        responses: {
            /** @description 按预期库存盘点或调拨 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["StockMove"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getProfitReport: {
        parameters: {
            query: {
                page?: components["parameters"]["Page"];
                size?: components["parameters"]["Size"];
                day: string;
                orderId?: string;
                productId?: string;
            };
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 按收款日查询逐行实收、已退、成本及利润 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["ProfitResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    updateOrderCosts: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path: {
                orderId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CostUpdate"];
            };
        };
        responses: {
            /** @description 登记原单实际物流支出或规格单位成本 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["ResultResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    listCampaigns: {
        parameters: {
            query?: {
                page?: components["parameters"]["Page"];
                size?: components["parameters"]["Size"];
            };
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 分页查看本店营销活动及核销统计 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["CampaignsResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    createCampaign: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CampaignCreate"];
            };
        };
        responses: {
            /** @description 创建本店日用品营销活动 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["CampaignResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    updateCampaign: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path: {
                campaignId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CampaignUpdate"];
            };
        };
        responses: {
            /** @description 按修订暂停或恢复本店活动 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["CampaignResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getMembership: {
        parameters: {
            query?: never;
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 查询本人本店会员、积分与权益 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["MembershipResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    updateMembership: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MembershipUpdate"];
            };
        };
        responses: {
            /** @description 主动加入或退出本店会员及领取活动券 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["MembershipResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    createStorePreview: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PreviewCreate"];
            };
        };
        responses: {
            /** @description 为已保存草稿签发五分钟预览 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["PreviewResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    revokeStorePreview: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path: {
                previewId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 撤销本店草稿预览 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["ResultResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getPreviewWechatCode: {
        parameters: {
            query?: never;
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
            };
            path: {
                previewId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 场景码仅用于打开预览，二维码不能延长原授权时间。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["PreviewImageResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    openStorePreview: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PreviewOpen"];
            };
        };
        responses: {
            /** @description 检查短时授权并只读打开本店装修布局 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["StoreHome"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getFreight: {
        parameters: {
            query?: never;
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["FreightResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    updateFreight: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["FreightUpdate"];
            };
        };
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["FreightResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    listInventory: {
        parameters: {
            query?: {
                page?: components["parameters"]["Page"];
                size?: components["parameters"]["Size"];
                skuId?: string;
                orderId?: string;
            };
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["InventoryPageResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getSalesReport: {
        parameters: {
            query?: never;
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["ReportResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    changeOrder: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path: {
                orderId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["OrderChange"];
            };
        };
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["AdminOrderResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    inspectReturn: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path: {
                ticketId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ReturnInspection"];
            };
        };
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["ReturnReceiptResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    listFunds: {
        parameters: {
            query: {
                page?: components["parameters"]["Page"];
                size?: components["parameters"]["Size"];
                day: string;
            };
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["BookPageResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getStatement: {
        parameters: {
            query: {
                day: string;
            };
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["StatementResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    compareStatement: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["StatementCreate"];
            };
        };
        responses: {
            /** @description 成功，金额一律为分。 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["StatementResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    listArtworks: {
        parameters: {
            query?: {
                department?: components["parameters"]["Department"];
                page?: components["parameters"]["Page"];
                size?: components["parameters"]["Size"];
            };
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 本店按类目分页选图 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["ArtworksResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    uploadArtwork: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ArtworkCreate"];
            };
        };
        responses: {
            /** @description 上传并规范化一张本店商品图 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["ArtworkResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    archiveArtwork: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path: {
                imageKey: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 停用本店未引用的上传图 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["ResultResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getNotifications: {
        parameters: {
            query?: never;
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 读取本人本店订阅及最近服务通知 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["NotificationsResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    updateNotifications: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["NotificationUpdate"];
            };
        };
        responses: {
            /** @description 本人明确选择本店通知渠道或撤销授权 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["NotificationsResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getOrderCare: {
        parameters: {
            query?: never;
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
            };
            path: {
                orderId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 读取本店原单凭证、药学服务及召回跟进 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["OrderCareResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    recordOrderCare: {
        parameters: {
            query?: never;
            header: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 一次业务意图生成一个 UUID，重试沿用该值。 */
                "X-Request-Id": components["parameters"]["RequestId"];
            };
            path: {
                orderId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CareCreate"];
            };
        };
        responses: {
            /** @description 登记服务、跟进或重试本单通知 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["OrderCareResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getVoucher: {
        parameters: {
            query?: never;
            header?: {
                /** @description 逻辑店铺，仅可选择服务端已有店铺。会话和数据必须绑定同一店铺。 */
                "X-Shop-Code"?: components["parameters"]["Shop"];
                /** @description 当前店铺的临时专区声明。只在内存保存。 */
                "X-Age-Pass"?: components["parameters"]["Age"];
            };
            path: {
                orderId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 读取本人本店已付款原单的销售凭证 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {integer} */
                        code: 0;
                        message: string;
                        data: components["schemas"]["VoucherResponse"];
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
}
