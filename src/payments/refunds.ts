import type { ServiceDeps } from '../deps.ts';
import { getOrder, refundableCents } from '../orders/orderStatus.ts';
import type { Refund } from '../store/types.ts';
import type { ProviderRefund } from './provider.ts';

export class RefundRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RefundRequestError';
  }
}

// Asks Paystream to refund part or all of an order.
export async function requestRefund(
  deps: ServiceDeps,
  orderId: string,
  amountCents: number,
  reason: string | null,
): Promise<ProviderRefund> {
  const order = await getOrder(deps.store, orderId);
  if (!order.chargeId || (order.status !== 'paid' && order.status !== 'partially_refunded')) {
    throw new RefundRequestError(`order ${orderId} is ${order.status} and cannot be refunded`);
  }
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) {
    throw new RefundRequestError('amountCents must be a positive whole number');
  }
  if (amountCents > refundableCents(order)) {
    throw new RefundRequestError(`at most ${refundableCents(order)} can still be refunded on order ${orderId}`);
  }

  const existing = await deps.store.refunds.listForOrder(orderId);
  const refund = await deps.provider.createRefund({
    chargeId: order.chargeId,
    amountCents,
    reason,
    idempotencyKey: `refund-${orderId}-${existing.length + 1}`,
    metadata: { orderId },
  });
  deps.logger.info('refund requested', { orderId, providerRefundId: refund.id, amountCents });
  return refund;
}

export async function listRefunds(deps: ServiceDeps, orderId: string): Promise<Refund[]> {
  await getOrder(deps.store, orderId);
  return deps.store.refunds.listForOrder(orderId);
}
