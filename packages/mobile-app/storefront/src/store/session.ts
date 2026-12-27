/** 本次应用内的身份和跨页意图。只存内存，页面隐藏不视作支付或订单完成。 */
import { create } from 'zustand';
import type { AgePassResponse, Department, LineInput, SessionResponse, ShopResponse } from '@liteshop/shared-types';
import { queryClient } from '../api/query.ts';

/** 购物车与直接购买都把最小购买意图交给确认页，不把商品明细或联系方式写入路由。 */
export interface Selection {
  items: LineInput[];
  fromCart: boolean;
}

/** 仅记住上一轮用来判定访问范围的值。公示正文、客服电话等仍由 React Query 持有。 */
type StoreAccess = Pick<ShopResponse,
  'revision' | 'privateEnabled' | 'otcEnabled' | 'pharmacistOnDuty' | 'privateUntil' | 'otcUntil'>;

/** scope 隔离每次授权后的所有请求。wipe 只在需要清除界面输入时改变，首次登录可保留规格。 */
interface BuyerState {
  shop: string;
  session?: SessionResponse;
  pass?: AgePassResponse;
  access?: StoreAccess;
  scope: number;
  wipe: number;
  selection?: Selection;
  department?: Department;
  logoutUnconfirmed?: boolean;
}

export const useBuyer = create<BuyerState>(() => ({ shop: __SHOP_CODE__, scope: 1, wipe: 1 }));

/** 先切换代次，再终止旧查询。已到达服务端的写操作不视作已取消，买家仍可在原店查单。 */
function replaceScope(changes: Partial<BuyerState>, wipe = true) {
  const previous = useBuyer.getState();
  useBuyer.setState({
    scope: previous.scope + 1, wipe: previous.wipe + Number(wipe),
    // 访客主动登录或首次确认时保留正在浏览的分类；退出和换店才重置为全部商品。
    selection: undefined, department: wipe ? undefined : previous.department, ...changes,
  });
  queryClient.removeQueries({ queryKey: ['buyer', previous.scope] });
}

/** 登录不会丢弃访客的短期声明。首次授权请求会由服务端将声明绑定到本会话。 */
export function signIn(session: SessionResponse) {
  replaceScope({ session, logoutUnconfirmed: false }, false);
}

/** 切换店铺或退登同时移除旧会话、选择与专区资料。无论服务端是否可达，旧授权都不能恢复。 */
export function signOut(shop = useBuyer.getState().shop, logoutUnconfirmed = false) {
  if (!__APPROVED_SHOPS__.some((entry) => entry.code === shop)) return;
  const current = useBuyer.getState();
  // 同店退登后公示仍可见。保留比对基准，避免下一次复核前重新登录、选购时漏掉资质变化。
  const access = current.shop === shop ? current.access : undefined;
  replaceScope({ shop, session: undefined, pass: undefined, access, logoutUnconfirmed });
  if (current.shop !== shop) queryClient.removeQueries({ queryKey: ['shop', current.shop] });
}

/** 注销请求已使用旧会话发出后立即清理本地内容。远端失败只提示本次退出，不能影响后来登录的身份。 */
export function endVisit(shop: string, remote?: Promise<{ ok: boolean }>) {
  signOut(shop);
  if (!remote) return;
  const scope = useBuyer.getState().scope;
  // 门店未确认、请求失败或断网均不能声称服务端令牌已经失效。
  void remote.then((result) => result.ok, () => false).then((confirmed) => {
    if (!confirmed && scope === useBuyer.getState().scope) useBuyer.setState({ logoutUnconfirmed: true });
  });
}

/** 声明只有在当前版本内生效，退出时同时移除选择、检索词和列表。 */
export function changePass(pass?: AgePassResponse) {
  replaceScope({ pass }, !pass);
}

/** 核准资料到期不会增加设置版本。按公开接口的有效开关与药师在岗状态一并判断能否沿用上次授权。 */
export function sameAccess(previous: StoreAccess, next: StoreAccess) {
  return previous.revision === next.revision
    && previous.privateUntil === next.privateUntil
    && previous.otcUntil === next.otcUntil
    && previous.privateEnabled === next.privateEnabled
    && previous.otcEnabled === next.otcEnabled
    && previous.pharmacistOnDuty === next.pharmacistOnDuty;
}

/** 旧响应可省略期限。新版显式空值、无法解析或已到期都只能收窄对应营业范围。 */
export function effectiveAccess<T extends StoreAccess>(shop: T, now = Date.now()): T {
  const valid = (until?: string | null) => until === undefined || (until !== null && Date.parse(until) > now);
  const privateEnabled = shop.privateEnabled && valid(shop.privateUntil);
  const otcEnabled = shop.otcEnabled && valid(shop.otcUntil);
  if (privateEnabled === shop.privateEnabled && otcEnabled === shop.otcEnabled) return shop;
  return { ...shop, privateEnabled, otcEnabled, pharmacistOnDuty: otcEnabled && shop.pharmacistOnDuty };
}

/** 只接收本店公示。首个读数仅建立基准，后续范围变化清除旧声明、报价和查询，保留买家查原单的会话。 */
export function syncStoreAccess(incoming: ShopResponse) {
  const shop = effectiveAccess(incoming);
  const current = useBuyer.getState();
  if (shop.code !== current.shop || (current.access && sameAccess(current.access, shop))) return;
  const { revision, privateEnabled, otcEnabled, pharmacistOnDuty, privateUntil, otcUntil } = shop;
  const access = { revision, privateEnabled, otcEnabled, pharmacistOnDuty, privateUntil, otcUntil };
  if (!current.access) useBuyer.setState({ access });
  else replaceScope({ access, pass: undefined });
}

/** 回前台或发请求前再比较绝对到期时间，避免后台暂停计时器后继续使用旧凭据。 */
export function expireCredentials(now = Date.now()) {
  const { session, pass } = useBuyer.getState();
  if (session && !(Date.parse(session.expiresAt) > now)) signOut();
  else if (pass && !(Date.parse(pass.expiresAt) > now)) changePass();
  // 许可证只关闭相应货架。保留登录，允许买家重新确认历史明细、查询退款和联系门店。
  const { access } = useBuyer.getState();
  if (!access) return;
  const allowed = effectiveAccess(access, now);
  if (allowed !== access) replaceScope({ access: allowed, pass: undefined });
}
