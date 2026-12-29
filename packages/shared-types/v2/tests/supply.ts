/** 商家端的仓配与财务契约只参与编译。所有编号均为合成值，不会请求真实库存或账务。 */
import type {
  ApiClient, ProfitResponse, PurchaseResponse, PurchasesResponse, StockMove, StockMovesResponse, SupplyResponse,
} from '@liteshop/shared-types';

declare const request: ApiClient;
declare const header: { 'X-Request-Id': string };

// 采购单使用服务端保存的供应商和规格，收货需带入已读修订，不能自行覆盖历史采购价。
const supply: Promise<SupplyResponse> = request('getSupply', {});
request('updateSupply', { header, body: { kind: 'SUPPLIER', name: '本机采购' } });
const list: Promise<PurchasesResponse> = request('listPurchases', { query: { page: 1, size: 20 } });
const purchase: Promise<PurchaseResponse> = request('createPurchase', {
  header, body: { supplierId: 'supplier', skuId: 'sku', quantity: 5, unitCents: 100 },
});
request('updatePurchase', {
  header, path: { purchaseId: 'purchase' }, body: { action: 'RECEIVE', revision: 1, lotNo: 'sample', expiresOn: '2030-01-01' },
});
// @ts-expect-error 创建采购单必须提供幂等标识。
request('createPurchase', { body: { supplierId: 'supplier', skuId: 'sku', quantity: 5, unitCents: 100 } });

// 调拨携带原仓预期实物数量。盘点可传零，不能通过省略 expected 绕过并发检查。
const moves: Promise<StockMovesResponse> = request('listStockMoves', { query: { batchId: 'batch' } });
const adjustment: Promise<StockMove> = request('createStockMove', {
  header, body: { batchId: 'batch', warehouseId: 'MAIN', action: 'COUNT', expected: 2, quantity: 0, reason: '复核' },
});
// @ts-expect-error 查询必须明确本次核对的批次。
request('listStockMoves', { query: {} });

// 成本缺失允许 null。财务可登记支出，不得自行传入核算后的利润。
const report: Promise<ProfitResponse> = request('getProfitReport', { query: { day: '2026-12-29' } });
const pending: ProfitResponse['profitCents'] = null;
const path = { orderId: 'order' };
request('updateOrderCosts', { header, path, body: { revision: 1, reason: '复核', shippingCents: 600 } });
// @ts-expect-error 商家调用端只能登记成本。
request('updateOrderCosts', { header, path, body: { revision: 1, reason: '复核', profitCents: 600 } });
