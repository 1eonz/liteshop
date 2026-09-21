import type { JSX } from 'react';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { ShoppingBag, ChevronLeft } from 'lucide-react';
import { formatPrice } from '@liteshop/shared-types';
import { ErrorState, FeedbackState } from '@liteshop/shared-components';
import { useDebounceAction } from '../../hooks/useDebounceAction';
import { useCart } from '../../features/cart/api/useCartQuery';
import { runCartCommand, type CartCommand } from '../../features/cart/api/cart-actions';
import { messages } from '../../i18n/messages';
import { CartLineItem } from './components/CartLineItem';
import { BottomTabBar } from '../../components/BottomTabBar';

/** Selection is local UI state; logged-in items come exclusively from the server cache. */
export function CartPage(): JSX.Element {
  const navigate = useNavigate();
  const client = useQueryClient();
  const { items: lines, query, authenticated } = useCart();
  const [excludedIds, setExcludedIds] = useState<number[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const selectedLines = lines.filter((line) => !excludedIds.includes(line.skuId) && !line.stale);
  const selectedIds = selectedLines.map((line) => line.skuId);
  const availableLines = lines.filter((line) => !line.stale);
  const total = selectedLines.reduce((sum, line) => sum + line.priceCents * line.quantity, 0);
  const [run, busy] = useDebounceAction(async (command: CartCommand) => {
    setError('');
    setNotice('');
    try {
      await runCartCommand(client, command);
      setNotice(messages.cartUpdated);
    } catch {
      setError(messages.cartWriteError);
    }
  }, 500);

  return (
    <main className="trade-page cart-page">
      <header className="trade-header">
        <Link className="back-link" to="/"><ChevronLeft aria-hidden="true" />{messages.back}</Link>
        <h1>{messages.cart}</h1>
      </header>
      {error && <p className="feedback error-state" role="alert">{error}</p>}
      {notice && <p className="action-feedback" role="status">{notice}</p>}
      {!authenticated && <p className="muted cart-notice">{messages.guestCartNotice}</p>}
      {authenticated && query.isLoading ? <FeedbackState>{messages.cartLoading}</FeedbackState>
        : authenticated && query.isError ? <ErrorState onRetry={() => void query.refetch()}>{messages.cartError}</ErrorState>
        : !lines.length ? (
          <section className="empty-state">
            <div className="empty-illustration"><ShoppingBag aria-hidden="true" /></div>
            <h2>{messages.cartEmpty}</h2>
            <p className="muted">{messages.cartEmptyDescription}</p>
            <Link className="primary-action inline-action" to="/">{messages.browse}</Link>
          </section>
        ) : (
          <>
            <label className="check-row">
              <input type="checkbox" disabled={busy || !availableLines.length}
                checked={!!availableLines.length && selectedLines.length === availableLines.length}
                onChange={(event) => setExcludedIds(event.target.checked ? [] : lines.map((line) => line.skuId))} />
              {messages.selectAll}<span className="muted">{messages.itemsCount(lines.length)}</span>
            </label>
            <section className="cart-list" aria-label={messages.cartItems} aria-busy={busy}>
              {lines.map((line) => <CartLineItem key={line.skuId} line={line} selected={selectedIds.includes(line.skuId)} busy={busy}
                onToggleSelected={(checked) => setExcludedIds((ids) => checked ? ids.filter((id) => id !== line.skuId) : [...ids, line.skuId])}
                onChangeQuantity={(quantity) => void run({ type: 'update', input: { skuId: line.skuId, quantity, priceCents: line.priceCents } })}
                onRemove={() => void run({ type: 'remove', skuId: line.skuId })} />)}
            </section>
            <footer className="checkout-bar checkout-bar--with-tabs">
              <span>{messages.total}<strong>{formatPrice(total)}</strong></span>
              <button className="primary-action" type="button" disabled={!selectedIds.length || busy}
                onClick={() => navigate('/order/confirm', { state: { selectedIds } })}>{messages.checkout} ({selectedIds.length})</button>
            </footer>
          </>
        )}
      <BottomTabBar active="cart" />
    </main>
  );
}
