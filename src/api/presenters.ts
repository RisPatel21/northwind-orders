import { addDays, formatDay, formatWeekday, isSameDay, startOfDay, toIsoDate } from '../lib/dates.ts';
import { formatMoney } from '../lib/money.ts';
import type { DeliveryEstimate } from '../shipping/deliveryDate.ts';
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

function shipsLabel(shipDate: Date, today: Date, locale: string): string {
  if (isSameDay(shipDate, today)) {
    return 'Ships today';
  }
  if (isSameDay(shipDate, addDays(today, 1))) {
    return 'Ships tomorrow';
  }
  return `Ships ${formatWeekday(shipDate, locale)}`;
}

// Shown on the checkout page under the shipping method.
export function presentDeliveryEstimate(estimate: DeliveryEstimate, now: Date, locale = 'en-US') {
  const today = startOfDay(now);
  return {
    carrier: estimate.carrier.name,
    shipDate: toIsoDate(estimate.shipDate),
    deliveryDate: toIsoDate(estimate.deliveryDate),
    shipsLabel: shipsLabel(estimate.shipDate, today, locale),
    deliveredBy: `Delivered by ${formatDay(estimate.deliveryDate, locale)}`,
  };
}
