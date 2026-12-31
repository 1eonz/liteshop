/** 会员活动、原价交易和预览的编译用例。所有请求只核对类型，不执行资金或预览操作。 */
import type {
  ApiClient, MembershipResponse, OrderCreate, OrderLine, PreviewImageResponse, PreviewResponse,
  QuoteCreate, QuoteResponse, StoreHome,
} from '@liteshop/shared-types';

declare const request: ApiClient;
declare const header: { 'X-Request-Id': string };
declare const code: string;
declare const campaignId: string;

// 本人加入后才能领取本店活动，积分由服务端核算。
const membership: Promise<MembershipResponse> = request('getMembership', {});
request('updateMembership', { header, body: { action: 'JOIN' } });
request('updateMembership', { header, body: { action: 'CLAIM', campaignId } });
// @ts-expect-error 买家不可自行设置积分。
request('updateMembership', { header, body: { action: 'JOIN', points: 100 } });

// 旧调用和旧回包可缺少全部增量字段。下单选同一活动，不接受调用端自报优惠。
declare const oldQuote: Omit<QuoteCreate, 'campaignId'>;
declare const oldOrder: Omit<OrderCreate, 'campaignId'>;
const regular: QuoteCreate = oldQuote;
const regularOrder: OrderCreate = oldOrder;
const discounted: QuoteCreate = { ...oldQuote, campaignId };
const discountedOrder: OrderCreate = { ...oldOrder, campaignId };
const oldResult: Pick<QuoteResponse, 'discountCents'> = {};
const oldLine: Pick<OrderLine, 'discountCents'> = {};
// @ts-expect-error 应付分值由服务端重新核对。
const tampered: OrderCreate = { ...oldOrder, discountCents: 999 };

// 运营台按页面与修订申请预览，撤销使用预览编号。短码不出现在请求路径和查询参数中。
const preview: Promise<PreviewResponse> = request('createStorePreview', { header, body: { pageId: 1, revision: 2 } });
const snapshot: Promise<StoreHome> = request('openStorePreview', { header, body: { code } });
// 普通发布快照和限时预览共享结构，预览值保留时区信息，消费端在到期时撤下。
declare const home: StoreHome;
const expiresAt: string | undefined = home.previewExpiresAt;
request('revokeStorePreview', { header, path: { previewId: 'sample' } });
// @ts-expect-error 预览通过正文提交短码，不能作为查询参数。
request('openStorePreview', { header, query: { code } });

// 体验版预览图与原手输流程分开。读取只传签发返回的记录编号，不接受出现在查询串的场景码。
const image: Promise<PreviewImageResponse> = request('getPreviewWechatCode', { path: { previewId: 'sample' } });
// @ts-expect-error 缺少预览记录编号时不能取图。
request('getPreviewWechatCode', {});
// @ts-expect-error 不能把场景码作为查询参数交给取图接口。
request('getPreviewWechatCode', { path: { previewId: 'sample' }, query: { code } });
