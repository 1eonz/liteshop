import type { JSX } from 'react';
import type { CartItem } from '@liteshop/shared-types';
import { formatPrice } from '@liteshop/shared-types';
import { Minus, Plus, Trash2, Package } from 'lucide-react';
import { cartItemName } from '../../../features/cart/model/cart-item';
import { messages } from '../../../i18n/messages';

interface CartLineItemProps {
  line: CartItem;
  selected: boolean;
  busy: boolean;
  onToggleSelected: (selected: boolean) => void;
  onChangeQuantity: (quantity: number) => void;
  onRemove: () => void;
}

/** 购物车商品行，封装选择、数量和删除三个局部交互。 */
export function CartLineItem({
  line,
  selected,
  busy,
  onToggleSelected,
  onChangeQuantity,
  onRemove,
}: CartLineItemProps): JSX.Element {
  const name = cartItemName(line);
  return (
    <article className="cart-item">
      <input
        type="checkbox"
        checked={selected}
        disabled={busy || line.stale}
        onChange={(event) => onToggleSelected(event.target.checked)}
        aria-label={messages.selectItem(name)}
      />
      <div className="cart-thumb" aria-hidden="true"><Package /></div>
      <div className="cart-line-content">
        <h2>{name}</h2>
        {line.skuCode && <p className="muted">{line.skuCode}</p>}
        {line.stale && <p className="error-state">{messages.unavailable}</p>}
        <strong>{formatPrice(line.priceCents)}</strong>
      </div>
      <div className="quantity-control">
        <button
          type="button"
          onClick={() => onChangeQuantity(Math.max(1, line.quantity - 1))}
          disabled={busy || line.stale || line.quantity <= 1}
          aria-label={messages.decrease}
        >
          <Minus aria-hidden="true" />
        </button>
        <span>{line.quantity}</span>
        <button
          type="button"
          onClick={() => onChangeQuantity(line.quantity + 1)}
          disabled={busy || line.stale}
          aria-label={messages.increase}
        >
          <Plus aria-hidden="true" />
        </button>
      </div>
      <button
        className="icon-action"
        type="button"
        onClick={onRemove}
        disabled={busy}
        aria-label={messages.removeItem(name)}
      >
        <Trash2 aria-hidden="true" />
      </button>
    </article>
  );
}
