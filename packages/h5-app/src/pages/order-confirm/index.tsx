import type { JSX } from 'react';
import { useRef, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Check, ChevronLeft, ChevronRight, MapPin, Package } from 'lucide-react';
import { formatPrice, type OrderDetail } from '@liteshop/shared-types';
import { ErrorState, FeedbackState } from '@liteshop/shared-components';
import { useDebounceAction } from '../../hooks/useDebounceAction';
import { useCart } from '../../features/cart/api/useCartQuery';
import { cartItemName } from '../../features/cart/model/cart-item';
import { useCheckoutAddressesQuery, useFreightQuery } from '../../features/checkout';
import { submitCheckout } from '../../features/checkout/api/submit-checkout';
import { messages } from '../../i18n/messages';

interface OrderConfirmLocationState { selectedIds?: number[] }

/** Cart and checkout consume the same server facts; order success owns its own state. */
export function OrderConfirmPage(): JSX.Element {
  const location = useLocation();
  const client = useQueryClient();
  const { items, authenticated, query: cartQuery } = useCart();
  const selectedIds = (location.state as OrderConfirmLocationState | null)?.selectedIds;
  const lines = items.filter((line) => !line.stale && (!selectedIds || selectedIds.includes(line.skuId)));
  const [remark, setRemark] = useState('');
  const [createdOrder, setCreatedOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const requestIdRef = useRef(crypto.randomUUID());
  const addressesQuery = useCheckoutAddressesQuery(authenticated);
  const address = addressesQuery.data?.find((item) => item.isDefault) ?? addressesQuery.data?.[0];
  const productAmount = lines.reduce((sum, line) => sum + line.priceCents * line.quantity, 0);
  const freightQuery = useFreightQuery({ items: lines.map(({ skuId, quantity }) => ({ skuId, quantity })), provinceCode: address?.provinceCode, productAmount });
  const freightAmount = freightQuery.data?.freightAmount ?? 0;
  const total = productAmount + freightAmount;
  const [submit, loading] = useDebounceAction(async () => {
    if (!authenticated || !address || !lines.length || createdOrder || !freightQuery.data) return;
    setError('');
    try {
      const result = await submitCheckout(client, {
        items: lines.map(({ skuId, quantity, priceCents }) => ({ skuId, quantity, priceCents })),
        addressSnapshot: { receiverName: address.receiverName, phone: address.phone, provinceCode: address.provinceCode, cityCode: address.cityCode, districtCode: address.districtCode, detail: address.detail },
        totalAmount: total, productAmount, freightAmount, remark: remark || undefined,
      }, requestIdRef.current);
      setCreatedOrder(result.order);
      if (result.cleanupFailed) setNotice(messages.cartCleanupError);
    } catch { setError(messages.orderCreateError); }
  }, 1000);

  if (!authenticated) return <Navigate to="/login" state={{ from: '/order/confirm' }} replace />;
  if (createdOrder) return (
    <main className="trade-page success-page">
      <div className="success-mark"><Check aria-hidden="true" /></div>
      <h1>{messages.orderCreated}</h1><p className="muted">{messages.orderCreatedDescription}</p>
      <strong className="detail-price">{formatPrice(createdOrder.totalAmount)}</strong>
      {notice && <p className="feedback" role="status">{notice}</p>}
      <Link className="primary-action inline-action" to={`/payment/${createdOrder.id}`}>{messages.payNow}</Link>
      <Link className="secondary-action inline-action" to={`/orders/${createdOrder.id}`}>{messages.viewOrder}</Link>
    </main>
  );
  return (
    <main className="trade-page">
      <header className="trade-header"><Link className="back-link" to="/cart"><ChevronLeft aria-hidden="true" />{messages.back}</Link><h1>{messages.confirmOrder}</h1></header>
      {cartQuery.isLoading ? <FeedbackState>{messages.cartLoading}</FeedbackState>
        : cartQuery.isError ? <ErrorState onRetry={() => void cartQuery.refetch()}>{messages.cartError}</ErrorState>
        : !lines.length ? <section className="empty-state"><Package aria-hidden="true" /><h2>{messages.noCheckoutItems}</h2><Link to="/cart">{messages.returnCart}</Link></section>
        : <>
          <section className="address-card">
            <div className="section-title"><h2><MapPin aria-hidden="true" />{messages.address}</h2><Link className="text-action" to="/addresses">{messages.manageAddress}<ChevronRight aria-hidden="true" /></Link></div>
            {addressesQuery.isLoading ? <FeedbackState>{messages.addressLoading}</FeedbackState>
              : addressesQuery.isError ? <ErrorState onRetry={() => void addressesQuery.refetch()}>{messages.addressError}</ErrorState>
              : address ? <><p><strong>{address.receiverName}</strong> {address.phone}</p><p className="muted">{address.detail}</p></> : <Link to="/addresses">{messages.addressMissing}</Link>}
          </section>
          <section className="checkout-items"><h2>{messages.itemList}</h2>
            {lines.map((line) => <article className="order-product" key={line.skuId}>
              <div className="cart-thumb"><Package aria-hidden="true" /></div>
              <div className="cart-line-content"><h3>{cartItemName(line)}</h3><p className="muted">{messages.quantity(line.quantity)}</p></div>
              <strong>{formatPrice(line.priceCents * line.quantity)}</strong>
            </article>)}
          </section>
          <label className="remark-field">{messages.remark}<textarea value={remark} onChange={(event) => setRemark(event.target.value)} placeholder={messages.remarkPlaceholder} maxLength={500} disabled={loading} /></label>
          <section className="cost-summary" aria-label={messages.payable}>
            <div className="summary-row"><span>{messages.productAmount}</span><span>{formatPrice(productAmount)}</span></div>
            <div className="summary-row"><span>{messages.freight}</span><span>{freightQuery.isFetching ? messages.calculating : freightQuery.isError || !freightQuery.data ? '—' : freightAmount ? formatPrice(freightAmount) : messages.freeFreight}</span></div>
          </section>
          {freightQuery.isError && <ErrorState onRetry={() => void freightQuery.refetch()}>{messages.freightError}</ErrorState>}
          {error && <p className="feedback error-state" role="alert">{error}</p>}
          <footer className="checkout-bar"><span>{messages.payable}<strong>{formatPrice(total)}</strong></span><button className="primary-action" type="button" disabled={loading || freightQuery.isFetching || freightQuery.isError || !freightQuery.data || !address} onClick={() => void submit()}>{loading ? messages.submitting : messages.submitOrder}</button></footer>
        </>}
    </main>
  );
}
