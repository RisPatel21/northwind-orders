import type { Clock } from '../lib/clock.ts';
import type { IdGenerator } from '../lib/ids.ts';
import type {
  CreateChargeRequest,
  CreateRefundRequest,
  PaymentProvider,
  ProviderCharge,
  ProviderEvent,
  ProviderRefund,
  RefundEvent,
} from './provider.ts';
import { PaymentProviderError } from './provider.ts';

// Payment methods the fake understands, mirroring Paystream's test cards.
export const TEST_CARD_OK = 'pm_card_visa';
export const TEST_CARD_DECLINED = 'pm_card_declined';

// In-memory Paystream. It keeps the charges and refunds it has made and the webhook events it
// would have sent, so a test can deliver them to the webhook handler in any order it likes.
export class FakePaymentProvider implements PaymentProvider {
  readonly charges: ProviderCharge[] = [];
  readonly refunds: ProviderRefund[] = [];
  readonly events: ProviderEvent[] = [];

  private readonly ids: IdGenerator;
  private readonly clock: Clock;
  private readonly responses = new Map<string, ProviderCharge | ProviderRefund>();

  constructor(options: { ids: IdGenerator; clock: Clock }) {
    this.ids = options.ids;
    this.clock = options.clock;
  }

  async createCharge(request: CreateChargeRequest): Promise<ProviderCharge> {
    const previous = this.responses.get(request.idempotencyKey);
    if (previous) {
      return structuredClone(previous as ProviderCharge);
    }
    const declined = request.paymentMethod === TEST_CARD_DECLINED;
    const charge: ProviderCharge = {
      id: this.ids.next('ch'),
      amountCents: request.amountCents,
      currency: request.currency,
      status: declined ? 'failed' : 'succeeded',
      failureCode: declined ? 'card_declined' : null,
      metadata: { ...request.metadata },
    };
    this.charges.push(charge);
    this.responses.set(request.idempotencyKey, charge);
    this.emit(declined ? 'charge.failed' : 'charge.succeeded', charge);
    return structuredClone(charge);
  }

  async createRefund(request: CreateRefundRequest): Promise<ProviderRefund> {
    const previous = this.responses.get(request.idempotencyKey);
    if (previous) {
      return structuredClone(previous as ProviderRefund);
    }
    const charge = this.charges.find((c) => c.id === request.chargeId);
    if (!charge || charge.status !== 'succeeded') {
      throw new PaymentProviderError('charge_not_refundable', `charge ${request.chargeId} cannot be refunded`);
    }
    const alreadyRefunded = this.refunds
      .filter((r) => r.chargeId === charge.id && r.status !== 'failed')
      .reduce((total, r) => total + r.amountCents, 0);
    if (alreadyRefunded + request.amountCents > charge.amountCents) {
      throw new PaymentProviderError('amount_too_large', 'refund exceeds the amount left on the charge');
    }
    const refund: ProviderRefund = {
      id: this.ids.next('re'),
      chargeId: charge.id,
      amountCents: request.amountCents,
      currency: charge.currency,
      status: 'pending',
      reason: request.reason,
      metadata: { ...request.metadata },
    };
    this.refunds.push(refund);
    this.responses.set(request.idempotencyKey, refund);
    this.emit('refund.created', refund);
    return structuredClone(refund);
  }

  // The bank confirms (or rejects) a refund some time after it was created.
  settleRefund(refundId: string, outcome: 'succeeded' | 'failed' = 'succeeded'): RefundEvent {
    const refund = this.refunds.find((r) => r.id === refundId);
    if (!refund) {
      throw new Error(`unknown refund ${refundId}`);
    }
    refund.status = outcome;
    return this.emit(outcome === 'succeeded' ? 'refund.succeeded' : 'refund.failed', refund) as RefundEvent;
  }

  eventsFor(objectId: string): ProviderEvent[] {
    return this.events.filter((event) => event.data.object.id === objectId);
  }

  private emit(type: ProviderEvent['type'], object: ProviderCharge | ProviderRefund): ProviderEvent {
    const event = {
      id: this.ids.next('evt'),
      type,
      createdAt: this.clock.now().toISOString(),
      data: { object: structuredClone(object) },
    } as ProviderEvent;
    this.events.push(event);
    return event;
  }
}
