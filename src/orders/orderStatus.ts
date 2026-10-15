import type { ServiceDeps } from '../deps.ts';
import type { Order, Store } from '../store/types.ts';
import { RecordNotFoundError } from '../store/types.ts';

export class OrderStateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OrderStateError';
  }
}

export async function getOrder(store: Store, orderId: string): Promise<Order> {
  const order = await store.orders.get(orderId);
  if (!order) {
    throw new RecordNotFoundError('order', orderId);
  }
  return order;
}

export function refundableCents(order: Order): number {
  return order.totalCents - order.refundedCents;
}

export async function markOrderPaid(deps: ServiceDeps, orderId: string, chargeId: string): Promise<Order> {
  const order = await getOrder(deps.store, orderId);
  if (order.status !== 'pending_payment') {
    // The charge webhook can arrive after the checkout request has already marked it paid.
    return order;
  }
  const paid: Order = { ...order, status: 'paid', chargeId, updatedAt: deps.clock.now().toISOString() };
  await deps.store.orders.update(paid);
  deps.logger.info('order paid', { orderId, chargeId });
  return paid;
}

export async function cancelOrder(deps: ServiceDeps, orderId: string): Promise<Order> {
  const order = await getOrder(deps.store, orderId);
  if (order.status !== 'pending_payment') {
    throw new OrderStateError(`order ${orderId} is ${order.status} and cannot be cancelled; refund it instead`);
  }
  const cancelled: Order = { ...order, status: 'cancelled', updatedAt: deps.clock.now().toISOString() };
  await deps.store.orders.update(cancelled);
  deps.logger.info('order cancelled', { orderId });
  return cancelled;
}

export async function applyRefundToOrder(deps: ServiceDeps, orderId: string, amountCents: number): Promise<Order> {
  const order = await getOrder(deps.store, orderId);
  const refundedCents = order.refundedCents + amountCents;
  const updated: Order = {
    ...order,
    refundedCents,
    status: refundedCents >= order.totalCents ? 'refunded' : 'partially_refunded',
    updatedAt: deps.clock.now().toISOString(),
  };
  await deps.store.orders.update(updated);
  return updated;
}
