import type { ServiceDeps } from '../deps.ts';
import { applyRefundToOrder, getOrder, refundableCents } from '../orders/orderStatus.ts';
import type { Refund } from '../store/types.ts';
import type { ProviderRefund } from './provider.ts';

export class RefundRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RefundRequestError';
  }
}

// Asks Paystream to refund part or all of an order. The refund is recorded when Paystream's
// webhook arrives (see recordRefund), which also covers refunds made in the Paystream dashboard.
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

export async function recordRefund(deps: ServiceDeps, providerRefund: ProviderRefund): Promise<Refund> {
  const existing = await deps.store.refunds.findByProviderId(providerRefund.id);
  if (existing) {
    return existing;
  }

  const order = await deps.store.orders.findByChargeId(providerRefund.chargeId);
  if (!order) {
    throw new RefundRequestError(`no order for charge ${providerRefund.chargeId}`);
  }

  const now = deps.clock.now().toISOString();
  const refund: Refund = {
    id: deps.ids.next('rf'),
    orderId: order.id,
    providerRefundId: providerRefund.id,
    amountCents: providerRefund.amountCents,
    currency: providerRefund.currency,
    status: 'pending',
    reason: providerRefund.reason,
    createdAt: now,
    updatedAt: now,
  };
  await deps.store.refunds.insert(refund);
  deps.logger.info('refund recorded', { orderId: order.id, refundId: refund.id, providerRefundId: providerRefund.id });
  return refund;
}

export async function completeRefund(deps: ServiceDeps, providerRefundId: string): Promise<Refund | null> {
  const refund = await deps.store.refunds.findByProviderId(providerRefundId);
  if (!refund) {
    deps.logger.warn('refund not found', { providerRefundId });
    return null;
  }

  const completed: Refund = { ...refund, status: 'succeeded', updatedAt: deps.clock.now().toISOString() };
  await deps.store.refunds.update(completed);
  const order = await applyRefundToOrder(deps, refund.orderId, refund.amountCents);
  deps.logger.info('refund succeeded', {
    orderId: order.id,
    refundId: refund.id,
    amountCents: refund.amountCents,
    orderStatus: order.status,
  });
  return completed;
}

export async function failRefund(deps: ServiceDeps, providerRefundId: string): Promise<Refund | null> {
  const refund = await deps.store.refunds.findByProviderId(providerRefundId);
  if (!refund) {
    deps.logger.warn('refund not found', { providerRefundId });
    return null;
  }

  const failed: Refund = { ...refund, status: 'failed', updatedAt: deps.clock.now().toISOString() };
  await deps.store.refunds.update(failed);
  deps.logger.warn('refund failed', { orderId: refund.orderId, refundId: refund.id });
  return failed;
}
