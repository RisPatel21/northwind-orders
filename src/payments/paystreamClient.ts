import type { Currency } from '../lib/money.ts';
import type {
  CreateChargeRequest,
  CreateRefundRequest,
  PaymentProvider,
  ProviderCharge,
  ProviderRefund,
} from './provider.ts';
import { PaymentProviderError } from './provider.ts';

export interface PaystreamClientOptions {
  apiKey: string;
  baseUrl: string;
  fetch?: typeof globalThis.fetch;
  timeoutMs?: number;
}

interface PaystreamChargeBody {
  id: string;
  amount: number;
  currency: string;
  status: 'succeeded' | 'failed';
  failure_code: string | null;
  metadata: Record<string, string>;
}

interface PaystreamRefundBody {
  id: string;
  charge: string;
  amount: number;
  currency: string;
  status: 'pending' | 'succeeded' | 'failed';
  reason: string | null;
  metadata: Record<string, string>;
}

// Paystream REST API, v1. Amounts are in minor units on both sides.
export class PaystreamClient implements PaymentProvider {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly fetch: typeof globalThis.fetch;
  private readonly timeoutMs: number;

  constructor(options: PaystreamClientOptions) {
    this.apiKey = options.apiKey;
    this.baseUrl = options.baseUrl.replace(/\/$/, '');
    this.fetch = options.fetch ?? globalThis.fetch;
    this.timeoutMs = options.timeoutMs ?? 10_000;
  }

  async createCharge(request: CreateChargeRequest): Promise<ProviderCharge> {
    const body = await this.post<PaystreamChargeBody>('/v1/charges', request.idempotencyKey, {
      amount: request.amountCents,
      currency: request.currency,
      payment_method: request.paymentMethod,
      metadata: request.metadata,
    });
    return {
      id: body.id,
      amountCents: body.amount,
      currency: body.currency.toUpperCase() as Currency,
      status: body.status,
      failureCode: body.failure_code,
      metadata: body.metadata,
    };
  }

  async createRefund(request: CreateRefundRequest): Promise<ProviderRefund> {
    const body = await this.post<PaystreamRefundBody>('/v1/refunds', request.idempotencyKey, {
      charge: request.chargeId,
      amount: request.amountCents,
      reason: request.reason,
      metadata: request.metadata,
    });
    return {
      id: body.id,
      chargeId: body.charge,
      amountCents: body.amount,
      currency: body.currency.toUpperCase() as Currency,
      status: body.status,
      reason: body.reason,
      metadata: body.metadata,
    };
  }

  private async post<T>(path: string, idempotencyKey: string, payload: unknown): Promise<T> {
    const response = await this.fetch(`${this.baseUrl}${path}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${this.apiKey}`,
        'content-type': 'application/json',
        'idempotency-key': idempotencyKey,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    const body = (await response.json().catch(() => ({}))) as { error?: { code?: string; message?: string } };
    if (!response.ok) {
      throw new PaymentProviderError(
        body.error?.code ?? `http_${response.status}`,
        body.error?.message ?? `Paystream answered ${response.status}`,
      );
    }
    return body as T;
  }
}
