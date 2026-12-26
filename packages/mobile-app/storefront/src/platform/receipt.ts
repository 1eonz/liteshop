/** 微信收货组件的固定来源见微信文档 order-shipping-half。只用于判定能否请求后端核实。 */
const CONFIRM_APP_ID = 'wx1183b055aeec94d1';

/** 外部平台报文使用未知类型逐层检查，缺少来源、状态或原交易任一信息均不发起确认。 */
export function isConfirmedReturn(source: unknown, merchant: string, trade: string) {
  if (!merchant || !trade || !source || typeof source !== 'object') return false;
  if (!('appId' in source) || source.appId !== CONFIRM_APP_ID || !('extraData' in source)) return false;
  const data = source.extraData;
  if (!data || typeof data !== 'object' || !('status' in data) || data.status !== 'success') return false;
  if (!('req_extradata' in data)) return false;
  const request = data.req_extradata;
  return Boolean(request && typeof request === 'object'
    && 'merchant_id' in request && request.merchant_id === merchant
    && 'merchant_trade_no' in request && request.merchant_trade_no === trade);
}
