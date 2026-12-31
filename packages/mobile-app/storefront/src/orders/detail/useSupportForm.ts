/** 原单申请表由页面持有。变更规格或件数时重置交接确认，服务端复核状态后才显示受理。 */
import { useState } from 'react';
import type { OrderResponse, TicketCreate } from '@liteshop/shared-types';
import {
  permitsReturn,
  supportChoices,
  supportRequest,
  unitsRemaining,
  type SupportChoice,
} from '../../features/orders/model';
import { useDebounceAction } from '../../hooks/useDebounceAction';
import { orderService } from '../../services/orders';
import { orderWords } from '../../words/orders';

/** 原单更新后用最新可见行和剩余上限判断可提交性，收起或重开后销毁之前的申请内容。 */
export function useSupportForm(order: OrderResponse, refreshing: boolean, onRefresh: () => void) {
  const [choice, setChoice] = useState<SupportChoice>();
  const [skuId, setSku] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [description, setDescription] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const ticket = useDebounceAction((body: TicketCreate, id) =>
    orderService.ticket(order.id, body, id),
  );
  const choices = supportChoices(order);
  const items = order.groups.flatMap((group) => group.items);
  const line = items.find((item) => item.skuId === skuId);
  const remaining = line ? unitsRemaining(line) : 0;
  const partial = choice === 'RETURN_UNITS';
  const returning = partial || (choice === 'REFUND' && permitsReturn(order));
  const blocked =
    ticket.busy ||
    ticket.cooling ||
    refreshing ||
    !line ||
    (returning && !confirmed) ||
    (partial && quantity > remaining);

  /** 交接范围发生变化后需要买家重新确认，不能沿用前一项勾选。 */
  function changeQuantity(next: number) {
    setQuantity(next);
    setConfirmed(false);
    ticket.clearError();
  }

  /** 换规格后回到一件，即使两个规格使用相同的展示名称也不共用选择。 */
  function selectLine(nextSku: string) {
    setSku(nextSku);
    changeQuantity(1);
  }

  /** 新建申请时优先选中首个有余量的规格；服务和质量反馈仍可选择所有可见行。 */
  function start(next?: SupportChoice) {
    const first =
      next === 'RETURN_UNITS' ? items.find((item) => unitsRemaining(item) > 0) : items[0];
    setChoice(next);
    selectLine(first?.skuId ?? '');
    setDescription('');
    setSubmitted(false);
    setInvalid(false);
  }

  /** 修改说明只重置输入错误，不改变本次规格与件数。 */
  function describe(next: string) {
    setInvalid(false);
    setDescription(next);
  }

  /** 失败时保留本次申请和重试标识。受理后重读原单，不把提交成功视为退款核实。 */
  function submit() {
    if (!choice || blocked) return;
    const body = supportRequest(order, choice, skuId, description, confirmed, quantity);
    if (!body) {
      setInvalid(!description.trim());
      return;
    }
    void ticket.run(body).then((result) => {
      if (!result) return;
      start();
      setSubmitted(true);
      onRefresh();
    });
  }

  return {
    choice,
    choices,
    items,
    line,
    remaining,
    quantity,
    description,
    submitted,
    confirmed,
    partial,
    returning,
    blocked,
    busy: ticket.busy,
    error: invalid ? orderWords.textRequired : ticket.error,
    start,
    changeQuantity,
    selectLine,
    describe,
    setConfirmed,
    submit,
  };
}
