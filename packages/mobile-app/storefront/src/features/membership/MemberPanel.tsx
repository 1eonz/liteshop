/** 我的页面与确认订单共用本店会员面板。只在买家主动展开后读取；退出门店不保留券和积分。 */
import { useState } from 'react';
import { Text, View } from '@tarojs/components';
import { useQuery } from '@tanstack/react-query';
import type { MembershipUpdate, QuoteResponse } from '@liteshop/shared-types';
import ShopButton from '../../components/ShopButton';
import coupon from '../../assets/icons/coupon.png';
import StoreLink from '../store/StoreLink';
import { Notice, Waiting } from '../../components/Feedback';
import { usePageReadable } from '../../hooks/usePageActive';
import { useDebounceAction } from '../../hooks/useDebounceAction';
import { queryClient } from '../../api/query';
import { errorText } from '../../api/protocol';
import { useBuyer } from '../../store/session';
import { membershipService } from '../../services/membership';
import { localTime } from '../../utils/display';
import { memberWords as words } from '../../words/membership';
import { feedback } from '../../words/feedback';
import { availableNow, eligibleOffer, offerText } from './model';

/** 有报价时仅处理选用和领取，不在确认页提供退会入口。 */
interface MemberPanelProps {
  quote?: QuoteResponse;
  disabled?: boolean;
  onPick?: (campaignId?: string) => void;
}

/** 会员意愿、核销状态和积分只认服务器结果。读取失败后允许刷新核对，提交中关闭写入口。 */
export default function MemberPanel({ quote, disabled = false, onPick }: MemberPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const scope = useBuyer((state) => state.scope);
  const active = usePageReadable();
  const key = ['buyer', scope, 'membership'];
  const query = useQuery({
    queryKey: key, enabled: expanded && active,
    queryFn: ({ signal }) => membershipService.read(signal),
  });
  const action = useDebounceAction(membershipService.update);
  const busy = disabled || action.busy || query.isFetching || !active;
  // 加入、领券和退会共用表单冷却，但读取结果后可以立即选券或收起面板。
  const writeDisabled = busy || action.cooling;
  const data = query.isSuccess && !query.isFetching ? query.data : undefined;
  const heading = quote ? words.pick : words.title;
  const close = quote ? words.close : words.hide;

  /** 提交后更新本人查询，旧门店响应绝不带回新会话。 */
  function update(body: MembershipUpdate) {
    if (writeDisabled || scope !== useBuyer.getState().scope) return;
    void action.run(body).then((result) => {
      if (!result || scope !== useBuyer.getState().scope) return;
      setLeaving(false);
      queryClient.setQueryData(key, result);
    });
  }

  /** 切换可见性时清理上次未提交的退会确认和操作错误，避免重开面板仍停在确认步骤。 */
  function togglePanel() {
    setLeaving(false);
    action.clearError();
    setExpanded(!expanded);
  }

  return (
    <View className="member-panel">
      <StoreLink icon={coupon} title={expanded ? close : heading}
        disabled={disabled || action.busy} expanded={expanded} onClick={togglePanel} />
      {expanded && active && (
        <View className="shop-stack">
          {query.isFetching && <Waiting />}
          {action.busy && <Text className="shop-note" aria-live="polite">{feedback.loading}</Text>}
          {query.isError && <Notice text={errorText(query.error)} onRetry={() => void query.refetch({ cancelRefetch: false })} />}
          <Notice text={action.error} />
          {data && (
            <>
              <Text className="shop-note">{words.rule}</Text>
              {data.joined ? <Text className="shop-subtitle">{words.points(data.points)}</Text> : (
                <ShopButton onClick={() => update({ action: 'JOIN' })} disabled={writeDisabled}>{words.join}</ShopButton>
              )}
              {!data.offers.length && <Text className="shop-note">{words.empty}</Text>}
              {data.offers.map((offer) => {
                const direct = offer.kind === 'FULL_REDUCTION';
                const canClaim = availableNow(offer) && !direct && offer.status === 'AVAILABLE' && data.joined;
                const canPick = quote && onPick && data.joined && eligibleOffer(offer, quote);
                return (
                  <View key={offer.id} className="shop-section shop-stack">
                    <Text className="shop-subtitle">{offer.name} · {offerText(offer)}</Text>
                    <Text>{direct && offer.status === 'AVAILABLE' ? words.direct : words.status[offer.status]}</Text>
                    <Text className="shop-note">{words.since} {localTime(offer.startsAt)}</Text>
                    <Text className="shop-note">{words.until} {localTime(offer.endsAt)}</Text>
                    {canClaim && (
                      <ShopButton disabled={writeDisabled} onClick={() => update({ action: 'CLAIM', campaignId: offer.id })}>
                        {words.claim}
                      </ShopButton>
                    )}
                    {canPick && <ShopButton disabled={busy} onClick={() => onPick?.(offer.id)}>{words.use}</ShopButton>}
                  </View>
                );
              })}
              {data.joined && !quote && (leaving ? (
                <>
                  <Text className="shop-note">{words.leaveNote}</Text>
                  <ShopButton disabled={writeDisabled} variant="danger" onClick={() => update({ action: 'LEAVE' })}>{words.leaveConfirm}</ShopButton>
                  <ShopButton disabled={busy} variant="plain" onClick={() => setLeaving(false)}>{feedback.cancel}</ShopButton>
                </>
              ) : <ShopButton disabled={busy} variant="plain" onClick={() => setLeaving(true)}>{words.leave}</ShopButton>)}
            </>
          )}
        </View>
      )}
    </View>
  );
}
