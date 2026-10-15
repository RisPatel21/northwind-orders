import type { ServiceDeps } from '../deps.ts';
import { markOrderPaid } from '../orders/orderStatus.ts';
import { completeRefund, failRefund, recordRefund } from '../payments/refunds.ts';
import type { ProviderEvent } from '../payments/provider.ts';

const KNOWN_TYPES = new Set<string>([
  'charge.succeeded',
  'charge.failed',
  'refund.created',
  'refund.succeeded',
  'refund.failed',
]);

export class InvalidEventError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidEventError';
  }
}

export function parseEvent(rawBody: string): ProviderEvent {
  let event: unknown;
  try {
    event = JSON.parse(rawBody);
  } catch {
    throw new InvalidEventError('body is not JSON');
  }
  const candidate = event as Partial<ProviderEvent> | null;
  if (
    typeof candidate?.id !== 'string' ||
    typeof candidate.type !== 'string' ||
    typeof candidate.data?.object?.id !== 'string'
  ) {
    throw new InvalidEventError('not a Paystream event');
  }
  return candidate as ProviderEvent;
}

// Applies one Paystream event. Throwing makes the HTTP layer answer 500, and Paystream then
// delivers the event again later (docs/payments.md).
export async function handleProviderEvent(deps: ServiceDeps, event: ProviderEvent): Promise<void> {
  const logger = deps.logger.child({ eventId: event.id, eventType: event.type });
  if (!KNOWN_TYPES.has(event.type)) {
    logger.debug('ignoring event type');
    return;
  }
  logger.info('webhook event received');

  switch (event.type) {
    case 'charge.succeeded': {
      const orderId = event.data.object.metadata.orderId;
      if (!orderId) {
        logger.warn('charge without an order id', { chargeId: event.data.object.id });
        return;
      }
      await markOrderPaid(deps, orderId, event.data.object.id);
      return;
    }
    case 'charge.failed':
      logger.info('charge failed', { chargeId: event.data.object.id, failureCode: event.data.object.failureCode });
      return;
    case 'refund.created':
      await recordRefund(deps, event.data.object);
      return;
    case 'refund.succeeded':
      await completeRefund(deps, event.data.object.id);
      return;
    case 'refund.failed':
      await failRefund(deps, event.data.object.id);
      return;
  }
}
