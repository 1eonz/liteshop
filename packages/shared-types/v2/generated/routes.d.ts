/** 由 docs/api-contracts/v2/openapi.yaml 自动生成。变更契约后请运行 pnpm generate，勿手改。 */

/** 由宿主将该相对前缀拼接到当前 API 来源上。 */
export declare const API_BASE: "/api/v2";
/** 以 operationId 选择方法、路径模板与是否要求业务 Bearer 会话。 */
export declare const routes: {
  readonly "getShop": Readonly<{"method":"GET","path":"/shop","bearer":false}>;
  readonly "confirmAge": Readonly<{"method":"POST","path":"/age-confirmations","bearer":false}>;
  readonly "login": Readonly<{"method":"POST","path":"/sessions","bearer":false}>;
  readonly "adminLogin": Readonly<{"method":"POST","path":"/admin/sessions","bearer":false}>;
  readonly "logout": Readonly<{"method":"DELETE","path":"/sessions/current","bearer":true}>;
  readonly "listProducts": Readonly<{"method":"GET","path":"/products","bearer":false}>;
  readonly "getProduct": Readonly<{"method":"GET","path":"/products/{productId}","bearer":false}>;
  readonly "getCart": Readonly<{"method":"GET","path":"/cart","bearer":true}>;
  readonly "setCartItem": Readonly<{"method":"PUT","path":"/cart/items/{skuId}","bearer":true}>;
  readonly "deleteCartItem": Readonly<{"method":"DELETE","path":"/cart/items/{skuId}","bearer":true}>;
  readonly "listAddresses": Readonly<{"method":"GET","path":"/addresses","bearer":true}>;
  readonly "createAddress": Readonly<{"method":"POST","path":"/addresses","bearer":true}>;
  readonly "updateAddress": Readonly<{"method":"PUT","path":"/addresses/{addressId}","bearer":true}>;
  readonly "deleteAddress": Readonly<{"method":"DELETE","path":"/addresses/{addressId}","bearer":true}>;
  readonly "createQuote": Readonly<{"method":"POST","path":"/quotes","bearer":true}>;
  readonly "createOrder": Readonly<{"method":"POST","path":"/orders","bearer":true}>;
  readonly "listOrders": Readonly<{"method":"GET","path":"/orders","bearer":true}>;
  readonly "getOrder": Readonly<{"method":"GET","path":"/orders/{orderId}","bearer":true}>;
  readonly "cancelOrder": Readonly<{"method":"POST","path":"/orders/{orderId}/cancellations","bearer":true}>;
  readonly "startPayment": Readonly<{"method":"POST","path":"/orders/{orderId}/payments","bearer":true}>;
  readonly "checkPayment": Readonly<{"method":"POST","path":"/orders/{orderId}/payment-checks","bearer":true}>;
  readonly "simulatePayment": Readonly<{"method":"POST","path":"/local/payments/{paymentId}/results","bearer":true}>;
  readonly "confirmReceipt": Readonly<{"method":"POST","path":"/orders/{orderId}/receipts","bearer":true}>;
  readonly "createTicket": Readonly<{"method":"POST","path":"/orders/{orderId}/tickets","bearer":true}>;
  readonly "getSummary": Readonly<{"method":"GET","path":"/admin/summary","bearer":true}>;
  readonly "getSettings": Readonly<{"method":"GET","path":"/admin/settings","bearer":true}>;
  readonly "updateSettings": Readonly<{"method":"PUT","path":"/admin/settings","bearer":true}>;
  readonly "listAdminProducts": Readonly<{"method":"GET","path":"/admin/products","bearer":true}>;
  readonly "updateProduct": Readonly<{"method":"PUT","path":"/admin/products/{productId}","bearer":true}>;
  readonly "addBatch": Readonly<{"method":"POST","path":"/admin/skus/{skuId}/batches","bearer":true}>;
  readonly "recallBatch": Readonly<{"method":"POST","path":"/admin/batches/{batchId}/recalls","bearer":true}>;
  readonly "listAdminOrders": Readonly<{"method":"GET","path":"/admin/orders","bearer":true}>;
  readonly "getAdminOrder": Readonly<{"method":"GET","path":"/admin/orders/{orderId}","bearer":true}>;
  readonly "shipOrder": Readonly<{"method":"POST","path":"/admin/orders/{orderId}/shipments","bearer":true}>;
  readonly "checkShipping": Readonly<{"method":"POST","path":"/admin/orders/{orderId}/shipping-checks","bearer":true}>;
  readonly "listTickets": Readonly<{"method":"GET","path":"/admin/tickets","bearer":true}>;
  readonly "replyTicket": Readonly<{"method":"PUT","path":"/admin/tickets/{ticketId}","bearer":true}>;
  readonly "listAudit": Readonly<{"method":"GET","path":"/admin/audit-logs","bearer":true}>;
  readonly "wechatCallback": Readonly<{"method":"POST","path":"/payments/wechat/callback","bearer":false}>;
};
