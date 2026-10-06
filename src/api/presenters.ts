import { formatMoney } from '../lib/money.ts';
import type { Order, Refund } from '../store/types.ts';

// The JSON shapes the storefront and the back office read. Keep field names stable: the
// storefront is released separately.

export function presentOrder(order: Order, locale = 'en-US') {
  return {
    id: order.id,
    customerId: order.customerId,
    status: order.status,
    currency: order.currency,
    totalCents: order.totalCents,
    total: formatMoney(order.totalCents, order.currency, locale),
    refundedCents: order.refundedCents,
    refunded: formatMoney(order.refundedCents, order.currency, locale),
    items: order.items,
    shipping: order.shipping,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

export function presentRefund(refund: Refund) {
  return {
    id: refund.id,
    providerRefundId: refund.providerRefundId,
    amountCents: refund.amountCents,
    currency: refund.currency,
    status: refund.status,
    reason: refund.reason,
    createdAt: refund.createdAt,
  };
}
