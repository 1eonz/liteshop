/** 报价和订单分两步请求。买家看见费用和条款并确认后才提交报价令牌。 */
import type { OrderCreate, QuoteCreate, QuoteResponse } from '@liteshop/shared-types';
import { intentHeader, write } from '../../api/client';
import { catalogService } from '../catalog';
import { checkQuoteItems } from './checkQuoteItems';

export const checkoutService = {
  /** 仅将省级地区和商品选择交给服务端，不在试算阶段提交手机号。 */
  quote(body: QuoteCreate, id: string) {
    return write('createQuote', { header: intentHeader(id), body });
  },
  /** 只在原报价可见时重查商品。授权变更或卸载取消查询时，各商品读取共享同一取消信号。 */
  review(quote: QuoteResponse, signal?: AbortSignal) {
    return checkQuoteItems(quote, (productId) => catalogService.detail(productId, signal));
  },
  /** 以已展示报价的总分值、完整联系方式与独立确认项提交。 */
  submit(body: OrderCreate, id: string) {
    return write('createOrder', { header: intentHeader(id), body });
  },
};
