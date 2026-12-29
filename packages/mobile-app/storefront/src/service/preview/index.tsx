/** 仅凭本次短时授权预览，页面隐藏、店铺或买家身份变化即清除所有内存快照和刷新任务。 */
import { useEffect, useRef, useState } from 'react';
import { Input, Text, View } from '@tarojs/components';
import { useDidHide, useRouter } from '@tarojs/taro';
import ShopButton from '../../components/ShopButton';
import { Notice, Waiting } from '../../components/Feedback';
import { useBuyer } from '../../store/session';
import { previewService } from '../../services/preview';
import { localTime } from '../../utils/display';
import { previewWords as words } from '../../words/preview';
import { activePreview, validPreviewCode } from './model';
import PreviewCanvas from './PreviewCanvas';

/** 授权只读，至多每 15 秒复核一次，网络异常立即撤下。正式 H5 不提供此能力。 */
export default function PreviewPage() {
  const { params } = useRouter();
  const scope = useBuyer((state) => state.scope);
  const [input, setInput] = useState('');
  const [failed, setFailed] = useState(false);
  const [snapshot, setSnapshot] = useState<ReturnType<typeof activePreview>>();
  const [ticket, setTicket] = useState(() => {
    if (!__PUBLIC_BROWSE_ONLY__ && validPreviewCode(params.scene)) return { scope, code: params.scene };
  });
  const current = useRef<AbortController>();

  /** 先取消请求，避免页面隐藏后复核结果又把草稿写回。 */
  function clear(error = false) {
    current.current?.abort();
    setTicket(undefined);
    setInput('');
    setSnapshot(undefined);
    setFailed(error);
  }

  useDidHide(() => clear());
  useEffect(() => {
    if (!ticket) return;
    if (ticket.scope !== scope) {
      clear();
      return;
    }
    const controller = new AbortController();
    current.current = controller;
    let expiry: ReturnType<typeof setTimeout>;
    let refresh: ReturnType<typeof setTimeout>;

    /** 每次仅保留当前店铺在期限内的成功应答，先前定时器不延长服务端有效期。 */
    function check(code: string) {
      if (controller.signal.aborted) return;
      void previewService.read(code, controller.signal).then((result) => {
        if (controller.signal.aborted || scope !== useBuyer.getState().scope) return;
        const view = activePreview(result);
        if (!view) return clear(true);
        setSnapshot(view);
        clearTimeout(expiry);
        expiry = setTimeout(() => clear(true), Math.max(0, view.deadline - Date.now()));
        refresh = setTimeout(() => check(code), 15000);
      }).catch(() => {
        if (!controller.signal.aborted) clear(true);
      });
    }

    check(ticket.code);
    return () => {
      controller.abort();
      clearTimeout(expiry);
      clearTimeout(refresh);
    };
  }, [ticket, scope]);

  /** 输入内容以原样提交，校验阶段锁住重复打开；不把临时码留在输入框。 */
  function open() {
    if (ticket || !validPreviewCode(input) || __PUBLIC_BROWSE_ONLY__) return;
    setFailed(false);
    setTicket({ code: input, scope });
    setInput('');
  }

  if (__PUBLIC_BROWSE_ONLY__) return <Text>{words.channel}</Text>;
  return (
    <View className="shop-page shop-stack">
      <Text className="shop-title">{words.title}</Text>
      {ticket && ticket.scope === scope ? (
        <>
          <View className="shop-row">
            <Text>{words.readonly}</Text>
            <ShopButton variant="plain" onClick={() => clear()}>{words.close}</ShopButton>
          </View>
          {snapshot ? (
            <>
              <Text className="shop-note">{words.expires} {localTime(snapshot.expiresAt)}</Text>
              <PreviewCanvas home={snapshot.home} />
            </>
          ) : <Waiting />}
        </>
      ) : (
        <>
          <Input password className="shop-input" value={input} placeholder={words.code} aria-label={words.code}
            onInput={(event) => setInput(event.detail.value)} />
          <Notice text={failed ? words.unavailable : ''} />
          <ShopButton disabled={!validPreviewCode(input)} onClick={open}>{words.open}</ShopButton>
        </>
      )}
    </View>
  );
}
