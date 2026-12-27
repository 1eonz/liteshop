/**
 * 用两端的调用方式验证经营增量和旧响应兼容性。仅参与 tsc 校验，不执行网络操作。
 * 每个错误示例只改变待测字段，避免其他无关错误使错误约束看似有效。
 */
import type {
  AdminSku,
  ApiBody,
  ApiClient,
  ApiData,
  OrderLine,
  ReturnItem,
  ReturnReceiptResponse,
  SkuDraft,
  StatementLine,
} from '@liteshop/shared-types';

// 仅声明宿主注入的请求函数与请求头，示例不持有真实凭据。
declare const request: ApiClient;
declare const header: { 'X-Request-Id': string };

// 员工停用时可省略重置密码，更新必须带当前版本，服务端返回的员工信息不能回显口令。
const staff: ApiBody<'updateStaff'> = { position: 'WAREHOUSE', active: false, revision: 1 };
// @ts-expect-error 员工管理入口不允许创建店主。
const owner: ApiBody<'createStaff'>['position'] = 'OWNER';
// @ts-expect-error 修改岗位必须提交当前修订号。
const staleStaff: ApiBody<'updateStaff'> = { position: 'SUPPORT', active: true };
// @ts-expect-error 员工列表不得向调用方提供密码。
type StaffPassword = ApiData<'listStaff'>['list'][number]['password'];

// 空店返回尚未登记的字段，提交时要显式提供未授权类目的空期限。
const emptyProfile: Pick<ApiData<'getStoreProfile'>, 'customerPhone' | 'evidence'> = {
  customerPhone: '', evidence: '',
};
const noLicense: Pick<ApiBody<'updateStoreProfile'>, 'privateUntil' | 'otcUntil'> = {
  privateUntil: null, otcUntil: null,
};
// @ts-expect-error 即使没有分项授权也必须明确提交两个分项的截止时间。
const partialLicense: typeof noLicense = { privateUntil: null };

// 历史响应可以没有分组、称重、退换条款和出库明细，新增规格必须提交实测重量和预警件数。
const oldProducts: Pick<ApiData<'listProducts'>, 'categories'> = {};
const oldSku: Pick<AdminSku, 'weightGrams' | 'lowStockThreshold'> = {};
const oldLine: Pick<OrderLine, 'weightGrams' | 'returnPolicy'> = {};
const oldOrder: Pick<ApiData<'getAdminOrder'>, 'dispatchLots' | 'internalNote' | 'revision'> = {};
const newSku: SkuDraft = { label: '单件', priceCents: 500, weightGrams: 250, lowStockThreshold: 0 };
// @ts-expect-error 新规格缺少单件含包装重量时不能作为草稿提交。
const unweighedSku: SkuDraft = { label: '单件', priceCents: 500, lowStockThreshold: 0 };
// @ts-expect-error 即使预警阈值为零也须明确提供。
const missingThreshold: SkuDraft = { label: '单件', priceCents: 500, weightGrams: 250 };

// 商品分组在两端可筛选，库存预警和归档查询仅对运营端开放。归档与发布各自独立。
request('listProducts', { query: { categoryId: 'daily' } });
request('listAdminProducts', { query: { categoryId: 'daily', archived: false, lowStock: true } });
// @ts-expect-error 买家查询不能携带运营端的预警筛选条件。
request('listProducts', { query: { lowStock: true } });
// @ts-expect-error 归档入口只允许改变 archived。
const publish: ApiBody<'archiveProduct'> = { revision: 1, published: true };
// @ts-expect-error 归档写操作必须携带 X-Request-Id。
request('archiveProduct', { path: { productId: 'sample' }, body: { revision: 1, archived: true } });

// 已出库整单退回沿用工单入口。同一规格和批次可按封签状态拆行，每行显式决定是否复入。
const refund: ApiBody<'createTicket'> = { skuId: 'sample', kind: 'REFUND', description: '申请整单退款' };
const returned: ApiBody<'createTicket'> = { ...refund, returnRequested: true };
const batch = { skuId: 'sample', lotNo: 'sample-lot', quantity: 1 };
const receipt: Promise<ReturnReceiptResponse> = request('inspectReturn', {
  header,
  path: { ticketId: 'ticket' },
  body: {
    evidence: 'sample-record',
    items: [
      { ...batch, condition: 'SEALED', restock: true },
      { ...batch, condition: 'OPENED', restock: false },
      { ...batch, condition: 'DAMAGED', restock: false },
    ],
  },
});
// @ts-expect-error 即使货品密封也不能省略复入意向。
const unspecified: ReturnItem = { ...batch, condition: 'SEALED' };

// 财务查询按记账日定位，渠道流水的方向和整数分金额独立传输，禁止字符串金额。
const day = '2026-01-01';
const charge: StatementLine = { kind: 'CHARGE', reference: 'charge', channelId: 'payment', amountCents: 500 };
const reversal: StatementLine = { kind: 'REFUND', reference: 'refund', channelId: 'reversal', amountCents: 500 };
request('compareStatement', { header, body: { day, entries: [charge, reversal] } });
request('getStatement', { query: { day } });
request('listFunds', { query: { day, page: 1 } });
// @ts-expect-error 账单读取不能省略记账日。
request('getStatement', {});
// @ts-expect-error 流水分页不能替代记账日。
request('listFunds', { query: { page: 1 } });
// @ts-expect-error 读取比较结果时不能重新提交账单正文。
request('getStatement', { query: { day }, body: { day, entries: [] } });
// @ts-expect-error 金额必须由数字传输，不能携带已格式化的小数文本。
const stringAmount: StatementLine = { ...charge, amountCents: '5.00' };
