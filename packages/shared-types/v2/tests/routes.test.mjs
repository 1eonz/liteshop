/** 从公开入口导入运行时常量，与原始 YAML 对照，防止声明通过而实际请求发错接口。 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { API_BASE, routes } from '@liteshop/shared-types';
import { parse } from 'yaml';

const file = new URL('../../../../docs/api-contracts/v2/openapi.yaml', import.meta.url);
const contract = parse(await readFile(file, 'utf8'));
const schemas = contract.components.schemas;

// 从原始路径反查每个操作，兼顾不同 HTTP 方法共用路径和导出多余旧路由两种回归。
test('运行时路由完整保留方法、路径、授权条件和相对前缀', () => {
  assert.equal(API_BASE, contract.servers[0].url);
  const names = [];
  for (const [path, methods] of Object.entries(contract.paths)) {
    for (const [method, operation] of Object.entries(methods)) {
      if (!operation.operationId) continue;
      names.push(operation.operationId);
      assert.deepEqual(routes[operation.operationId], {
        path,
        method: method.toUpperCase(),
        bearer: (operation.security ?? contract.security ?? []).some((item) => 'Bearer' in item),
      });
    }
  }
  assert.deepEqual(Object.keys(routes).sort(), names.sort());
});

// 检查业务请求和平台通知两套互斥的请求头规则，防止对回调附加登录态或业务幂等标识。
test('所有业务写入要求防重标识，平台通知保留独立协议', () => {
  for (const [id, route] of Object.entries(routes)) {
    const operation = contract.paths[route.path][route.method.toLowerCase()];
    // 引用和内联参数的必填性需要一起判断，避免漏查复用参数。
    const requiredHeaders = operation.parameters
      .map((parameter) => {
        if (!parameter.$ref) return parameter;
        const name = parameter.$ref.split('/').at(-1);
        return contract.components.parameters[name];
      })
      .filter((parameter) => parameter.in === 'header' && parameter.required)
      .map((parameter) => parameter.name);
    if (id === 'wechatCallback') {
      assert.deepEqual(requiredHeaders.sort(), [
        'Wechatpay-Nonce', 'Wechatpay-Serial', 'Wechatpay-Signature', 'Wechatpay-Timestamp',
      ]);
      assert.equal(operation.responses['200'].content, undefined);
      continue;
    }
    assert.deepEqual(requiredHeaders, route.method === 'GET' ? [] : ['X-Request-Id'], id);
  }
});

// 同时核对具名枚举和 DTO 内联枚举，避免生成器改前缀、改大小写导致调用方失配。
test('每个业务模型均可具名导入，枚举保持大写字面量约定', async () => {
  const types = await readFile(new URL('../generated/openapi.d.ts', import.meta.url), 'utf8');
  for (const [name, model] of Object.entries(schemas)) {
    assert.ok(types.includes(`export type ${name} = components['schemas']['${name}'];`), name);
    for (const property of [model, ...Object.values(model.properties ?? {})]) {
      if (property.type !== 'string') continue;
      for (const option of property.enum ?? []) assert.match(option, /^[A-Z][A-Z0-9_]*$/);
    }
  }
});

// 逐项覆盖经营与装修增量，防止重生成时遗漏某个操作，或在 Bearer 之外意外允许匿名访问。
test('建店、商品、履约、对账和装修的新增操作均限运营端登录后调用', () => {
  const operations = [
    'getAccess', 'listStaff', 'createStaff', 'updateStaff', 'changePassword',
    'getStoreProfile', 'updateStoreProfile', 'listAdminCategories', 'createCategory', 'updateCategory',
    'createProduct', 'updateProductDraft', 'archiveProduct', 'getFreight', 'updateFreight',
    'listInventory', 'getSalesReport', 'changeOrder', 'inspectReturn', 'listFunds',
    'compareStatement', 'getStatement', 'getStorePages', 'updateStorePages',
    'getSupply', 'updateSupply', 'listPurchases', 'createPurchase', 'updatePurchase',
    'listStockMoves', 'createStockMove', 'getProfitReport', 'updateOrderCosts',
    'listCampaigns', 'createCampaign', 'updateCampaign', 'createStorePreview', 'revokeStorePreview',
    'getPreviewWechatCode',
  ];
  for (const id of operations) {
    const route = routes[id];
    assert.ok(route, id);
    assert.match(route.path, /^\/admin\//, id);
    assert.equal(route.bearer, true, id);
    const operation = contract.paths[route.path][route.method.toLowerCase()];
    assert.deepEqual(operation.security ?? contract.security, [{ Bearer: [] }], id);
  }
});

// 公开首页只读生效快照，避免把草稿名称和回退记录写入访客响应。旧店无需提供新增字段。
test('门店响应兼容固定首页，只有运营端可读取完整草稿与前次版本', () => {
  const shop = schemas.ShopResponse;
  assert.equal(shop.required.includes('home'), false);
  assert.deepEqual(shop.properties.home.anyOf, [{ $ref: '#/components/schemas/StoreHome' }, { type: 'null' }]);
  assert.deepEqual(Object.keys(schemas.StoreHome.properties).sort(), [
    'artworks', 'components', 'pageId', 'previewExpiresAt', 'revision',
  ]);
  // 只有短码预览需要到期时间，已发布首页和旧快照仍可省略。
  assert.equal(schemas.StoreHome.required.includes('previewExpiresAt'), false);
  assert.equal(schemas.StoreHome.properties.previewExpiresAt.format, 'date-time');
  assert.equal(schemas.StoreHome.required.includes('artworks'), false);
  assert.equal(schemas.StoreHome.properties.artworks.maxItems, 3);
  assert.equal(schemas.StoreHome.additionalProperties, false);
  assert.deepEqual([...schemas.StorePagesResponse.required].sort(), ['pages', 'previous', 'published', 'revision']);
  assert.deepEqual(routes.getStorePages, { path: '/admin/store-pages', method: 'GET', bearer: true });
  assert.deepEqual(routes.updateStorePages, { path: '/admin/store-pages', method: 'PUT', bearer: true });
});

// 预览只按本店短码读取首页。会员资产始终需要登录，旧客户端省略活动编号仍可交易。
test('限时预览只公开指定快照，会员操作认证且保持旧报价与原单兼容', () => {
  for (const name of ['getMembership', 'updateMembership']) assert.equal(routes[name].bearer, true);
  const preview = routes.openStorePreview;
  assert.deepEqual(preview, { method: 'POST', path: '/store-previews', bearer: false });
  assert.deepEqual(schemas.PreviewOpen.required, ['code']);
  const response = contract.paths[preview.path].post.responses['200'].content['application/json'];
  assert.equal(response.schema.properties.data.$ref, '#/components/schemas/StoreHome');
  for (const dto of [schemas.QuoteCreate, schemas.OrderCreate]) {
    assert.equal(dto.required.includes('campaignId'), false);
    assert.equal(dto.properties.discountCents, undefined);
  }
  for (const dto of [schemas.QuoteResponse, schemas.OrderLine]) {
    assert.equal(dto.required.includes('discountCents'), false);
    assert.equal(dto.properties.discountCents.minimum, 0);
  }
});

// 读取预览图不能泄漏明文短码或重签授权，图片上限按 512 KiB 编码后每三字节占四字符计算。
test('体验版预览图仅凭签发记录编号读取，返回受限图片与原截止时间', () => {
  const route = routes.getPreviewWechatCode;
  assert.deepEqual(route, { method: 'GET', path: '/admin/store-previews/{previewId}/wechat-code', bearer: true });
  const operation = contract.paths[route.path].get;
  assert.equal(operation.requestBody, undefined);
  assert.deepEqual(operation.parameters.map((param) => param.$ref ?? param.name), [
    '#/components/parameters/Shop', 'previewId',
  ]);
  const response = operation.responses['200'].content['application/json'];
  assert.equal(response.schema.properties.data.$ref, '#/components/schemas/PreviewImageResponse');
  const model = schemas.PreviewImageResponse;
  assert.deepEqual(Object.keys(model.properties).sort(), ['expiresAt', 'imageData']);
  assert.deepEqual([...model.required].sort(), ['expiresAt', 'imageData']);
  assert.equal(model.additionalProperties, false);
  assert.equal(model.properties.imageData.minLength, 1);
  assert.equal(model.properties.imageData.maxLength, 4 * Math.ceil(512 * 1024 / 3));
  assert.equal(model.properties.expiresAt.format, 'date-time');
});

// 八个操作均要求店内身份。图片上传上限是原图的 Base64 长度，返回给买家的缩略图另用较小的上限。
test('经营操作必须登录，商品图协议仅接收 JPEG 和 PNG，限制原图及缩略图长度', () => {
  for (const id of [
    'listArtworks', 'uploadArtwork', 'archiveArtwork', 'getNotifications',
    'updateNotifications', 'getOrderCare', 'recordOrderCare', 'getVoucher',
  ]) assert.equal(routes[id].bearer, true, id);
  const { mime, content } = schemas.ArtworkCreate.properties;
  assert.deepEqual(mime.oneOf.map((format) => format.const).sort(), ['image/jpeg', 'image/png']);
  assert.equal(content.maxLength, 768 * 1024 * 4 / 3);
  for (const name of ['ArtworkResponse', 'AdminProductResponse', 'ProductSummary', 'ProductResponse', 'CartLine', 'OrderLine']) {
    assert.equal(schemas[name].properties.imageData.maxLength, 32768, name);
  }
});

// TypeScript 将件数与分值都映射成 number，另查契约上下限。实收件数清零并不证明退款到账。
test('按件退回只接受正整数，保留整退入口并区分可退件数与资金进度', () => {
  const { returnQuantity } = schemas.TicketCreate.properties;
  assert.equal(returnQuantity.type, 'integer');
  assert.equal(returnQuantity.minimum, 1);
  assert.equal(returnQuantity.maximum, 99);
  assert.equal(schemas.TicketCreate.required.includes('returnQuantity'), false);
  assert.equal(schemas.TicketResponse.properties.refundVerified.type, 'boolean');
  for (const field of [
    schemas.OrderLine.properties.returnableQuantity, schemas.DispatchLot.properties.returnableQuantity,
    schemas.TicketResponse.properties.refundCents, schemas.VoucherResponse.properties.refundedCents,
    schemas.OrderResponse.properties.refundedCents, schemas.AdminOrderResponse.properties.refundedCents,
  ]) {
    assert.equal(field.type, 'integer');
    assert.equal(field.minimum, 0);
  }
});

// 生成后的 string 类型无法体现只写约束，单独核对密码字段及对外可见的资料边界。
test('七种岗位中仅普通岗位可分配，员工凭据和档案依据不进入公开响应', () => {
  const staff = ['CATALOG', 'FINANCE', 'MANAGER', 'REVIEWER', 'SUPPORT', 'WAREHOUSE'];
  assert.deepEqual([...schemas.StaffRole.enum].sort(), [...staff, 'OWNER'].sort());
  for (const model of [schemas.StaffCreate, schemas.StaffUpdate]) {
    assert.deepEqual([...model.properties.position.enum].sort(), staff);
    assert.equal(model.properties.password.writeOnly, true);
  }
  assert.equal(schemas.PasswordUpdate.properties.currentPassword.writeOnly, true);
  assert.equal(schemas.PasswordUpdate.properties.newPassword.writeOnly, true);
  for (const model of [schemas.AccessResponse, schemas.StaffResponse, schemas.ShopResponse]) {
    assert.equal(model.additionalProperties, false);
    for (const field of ['password', 'currentPassword', 'newPassword', 'evidence']) {
      assert.equal(Object.hasOwn(model.properties, field), false, field);
    }
  }
});

// 件、克和分都映射成 number。显式检查单位下限，允许免运费和零阈值，禁止零重量与零计费步长。
test('运营端的重量、运费、库存预警和验收件数保留整数下限', () => {
  const { weightGrams, lowStockThreshold } = schemas.SkuDraft.properties;
  const { firstUnits, stepUnits, firstCents, stepCents } = schemas.FreightRule.properties;
  for (const field of [weightGrams, firstUnits, stepUnits, schemas.ReturnItem.properties.quantity]) {
    assert.equal(field.type, 'integer');
    assert.equal(field.minimum, 1);
  }
  for (const field of [lowStockThreshold, firstCents, stepCents]) {
    assert.equal(field.type, 'integer');
    assert.equal(field.minimum, 0);
  }
});

// 单笔金额必须为正，按日汇总可能超过普通整数列的上限，但不能超过 JS 安全整数。
test('账单按自然日传输，单笔收退款和报表汇总使用各自的整数范围', () => {
  for (const model of [schemas.StatementCreate, schemas.StatementResponse, schemas.ReportDay]) {
    assert.equal(model.properties.day.format, 'date');
  }
  assert.deepEqual([...schemas.FundKind.enum].sort(), ['CHARGE', 'REFUND']);
  for (const model of [schemas.StatementLine, schemas.BookEntry]) {
    assert.equal(model.properties.amountCents.type, 'integer');
    assert.equal(model.properties.amountCents.minimum, 1);
  }
  const { paidCents, refundCents } = schemas.ReportDay.properties;
  for (const field of [paidCents, refundCents, schemas.ReportProduct.properties.subtotalCents]) {
    assert.equal(field.type, 'integer');
    assert.equal(field.minimum, 0);
    assert.equal(field.maximum, Number.MAX_SAFE_INTEGER);
  }
});
