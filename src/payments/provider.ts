import type { Currency } from '../lib/money.ts';

// The parts of the payment provider (Paystream) that the service uses. PaystreamClient talks to
// the real API; FakePaymentProvider stands in for it in tests and local runs.

export interface ProviderCharge {
  id: string;
  amountCents: number;
  currency: Currency;
  status: 'succeeded' | 'failed';
  failureCode: string | null;
  metadata: Record<string, string>;
}

export interface ProviderRefund {
  id: string;
  chargeId: string;
  amountCents: number;
  currency: Currency;
  status: 'pending' | 'succeeded' | 'failed';
  reason: string | null;
  metadata: Record<string, string>;
}

interface EventBase<TType extends string, TObject> {
  id: string;
  type: TType;
  createdAt: string;
  // The object as it was when the event was created.
  data: { object: TObject };
}

export type ChargeEvent = EventBase<'charge.succeeded' | 'charge.failed', ProviderCharge>;
export type RefundEvent = EventBase<'refund.created' | 'refund.succeeded' | 'refund.failed', ProviderRefund>;
export type ProviderEvent = ChargeEvent | RefundEvent;

export interface CreateChargeRequest {
  amountCents: number;
  currency: Currency;
  paymentMethod: string;
  idempotencyKey: string;
  metadata: Record<string, string>;
}

export interface CreateRefundRequest {
  chargeId: string;
  amountCents: number;
  reason: string | null;
  idempotencyKey: string;
  metadata: Record<string, string>;
}

export interface PaymentProvider {
  createCharge(request: CreateChargeRequest): Promise<ProviderCharge>;
  createRefund(request: CreateRefundRequest): Promise<ProviderRefund>;
}

export class PaymentProviderError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'PaymentProviderError';
    this.code = code;
  }
}
