import type { JSX } from 'react';
import { formatPrice, type OrderItemResponse } from '@liteshop/shared-types';
import { ProductImage } from './ProductImage';
import { messages } from '../i18n/messages';

interface OrderProductsProps { items: OrderItemResponse[] }

/** Order snapshots already contain images; use them without per-item product requests. */
export function OrderProducts({ items }: OrderProductsProps): JSX.Element {
  return <div className="order-products">{items.map((item) => (
    <article className="order-product" key={item.id}>
      <ProductImage className="order-product__image" src={item.productImage} alt={item.productName} />
      <div className="cart-line-content"><h3>{item.productName}</h3><p className="muted">{item.skuName}</p><strong>{formatPrice(item.unitPrice)}</strong></div>
      <span className="order-product__quantity" aria-label={messages.quantity(item.quantity)}>× {item.quantity}</span>
    </article>
  ))}</div>;
}
