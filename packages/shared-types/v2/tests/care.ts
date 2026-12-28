/** 按真实包入口校验经营、通知和售后请求。只参与类型检查，不读取原图、发通知或操作资金。 */
import type {
  ApiBody, ApiClient, ApiData, ArtworkResponse, DispatchLot,
  OrderLine, ProductSummary, TicketResponse, VoucherResponse,
} from '@liteshop/shared-types';

// 请求标识和图片内容由宿主提供。旧商品可只有随包素材键，新上传必须显式提供图片格式。
declare const request: ApiClient;
declare const header: { 'X-Request-Id': string };
declare const content: string;
const oldPicture: Pick<ProductSummary, 'imageData'> = {};
const picture: ApiBody<'uploadArtwork'> = { department: 'DAILY', mime: 'image/jpeg', content };
const png: ApiBody<'uploadArtwork'> = { ...picture, mime: 'image/png' };
const uploaded: Promise<ArtworkResponse> = request('uploadArtwork', { header, body: png });
request('listArtworks', { query: { page: 1, size: 12, department: 'DAILY' } });
request('archiveArtwork', { header, path: { imageKey: 'sample' } });
// @ts-expect-error 商品图不能用携带脚本或外链的矢量文档。
const unsupported: ApiBody<'uploadArtwork'> = { ...picture, mime: 'image/svg+xml' };
// @ts-expect-error 停用属于写入，不得遗漏同一意图的请求标识。
request('archiveArtwork', { path: { imageKey: 'sample' } });

// 撤销时两项授权均明确传值，并附带读取时的修订号。买家通知不能承载内部记录正文。
request('getNotifications', {});
request('updateNotifications', { header, body: { revision: 2, subscribe: false, sms: false } });
// @ts-expect-error 不能无版本覆盖另一终端的授权结果。
const unversioned: ApiBody<'updateNotifications'> = { subscribe: false, sms: true };
// @ts-expect-error 买家不能通过通知读取内部服务记录。
type InternalNote = ApiData<'getNotifications'>['list'][number]['note'];

// 买家按订单读取原始凭证，商家按原通知跟进。尚无凭证时商家数据允许为空。
const path = { orderId: 'sample' };
const voucher: Promise<VoucherResponse> = request('getVoucher', { path, header: { 'X-Age-Pass': 'sample' } });
const unavailable: ApiData<'getOrderCare'>['voucher'] = null;
request('recordOrderCare', {
  path, header, body: { kind: 'FOLLOW_UP', note: '待再次联系', noticeId: 'notice', outcome: 'UNREACHED' },
});
// @ts-expect-error 操作人由服务端根据本店会话确定。
const impersonated: ApiBody<'recordOrderCare'> = { kind: 'PHARMACY', note: '已登记', actorId: 'sample' };

// 历史整退不依赖新增字段。按件申请只报数量，退款金额与结果均由服务端核实。
const oldTicket: Pick<TicketResponse, 'returnQuantity' | 'refundCents' | 'refundVerified'> = {};
const oldOrder: Pick<ApiData<'getOrder'>, 'refundedCents'> = {};
const oldItem: Pick<OrderLine, 'returnableQuantity'> = {};
const oldLot: Pick<DispatchLot, 'returnableQuantity'> = {};
const partial: ApiBody<'createTicket'> = {
  kind: 'REFUND', skuId: 'sample', description: '申请退回一件', returnRequested: true, returnQuantity: 1,
};
request('createTicket', { path, header, body: partial });
// @ts-expect-error 买家无权指定退款分值。
const override: ApiBody<'createTicket'> = { ...partial, refundCents: 1 };
