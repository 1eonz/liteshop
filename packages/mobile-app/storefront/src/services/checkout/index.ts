/** 报价和订单分两步请求。买家看见费用和条款并确认后才提交报价令牌。 */
import type { OrderCreate, QuoteCreate } from '@liteshop/shared-types';
import { intentHeader, write } from '../../api/client';

export const checkoutService = {
  /** 仅将省级地区和商品选择交给服务端，不在试算阶段提交手机号。 */
  quote(body: QuoteCreate, id: string) {
    return write('createQuote', { header: intentHeader(id), body });
  },
  /** 以已展示报价的总分值、完整联系方式与独立确认项提交。 */
  submit(body: OrderCreate, id: string) {
    return write('createOrder', { header: intentHeader(id), body });
  },
};
