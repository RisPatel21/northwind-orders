import type { ServiceDeps } from '../deps.ts';
import { getOrder, markOrderPaid, OrderStateError } from '../orders/orderStatus.ts';
import type { Order } from '../store/types.ts';
import type { ProviderCharge } from './provider.ts';

export interface PaymentResult {
  order: Order;
  charge: ProviderCharge;
}

export async function payOrder(deps: ServiceDeps, orderId: string, paymentMethod: string): Promise<PaymentResult> {
  const order = await getOrder(deps.store, orderId);
  if (order.status !== 'pending_payment') {
    throw new OrderStateError(`order ${orderId} is ${order.status} and cannot be paid`);
  }

  const charge = await deps.provider.createCharge({
    amountCents: order.totalCents,
    currency: order.currency,
    paymentMethod,
    // One charge per order, even if checkout retries the request.
    idempotencyKey: `charge-${order.id}`,
    metadata: { orderId: order.id },
  });

  if (charge.status !== 'succeeded') {
    deps.logger.warn('charge failed', { orderId, chargeId: charge.id, failureCode: charge.failureCode });
    return { order, charge };
  }
  return { order: await markOrderPaid(deps, order.id, charge.id), charge };
}
