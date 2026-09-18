import type { Currency } from '../lib/money.ts';

export type OrderStatus = 'pending_payment' | 'paid' | 'partially_refunded' | 'refunded' | 'cancelled';

export interface LineItem {
  sku: string;
  name: string;
  unitPriceCents: number;
  quantity: number;
}

export interface ShippingDetails {
  country: string;
  timeZone: string;
  carrierId: string;
}

export interface Order {
  id: string;
  customerId: string;
  currency: Currency;
  items: LineItem[];
  totalCents: number;
  refundedCents: number;
  status: OrderStatus;
  chargeId: string | null;
  shipping: ShippingDetails;
  createdAt: string;
  updatedAt: string;
}

export interface OrderRepository {
  get(id: string): Promise<Order | null>;
  findByChargeId(chargeId: string): Promise<Order | null>;
  insert(order: Order): Promise<void>;
  update(order: Order): Promise<void>;
}

// The service only talks to storage through this interface. Production runs it on Postgres
// (see docs/architecture.md); the in-memory version is used for local runs and tests.
export interface Store {
  orders: OrderRepository;
}

export class RecordNotFoundError extends Error {
  constructor(kind: string, id: string) {
    super(`${kind} ${id} not found`);
    this.name = 'RecordNotFoundError';
  }
}

export class DuplicateRecordError extends Error {
  constructor(kind: string, id: string) {
    super(`${kind} ${id} already exists`);
    this.name = 'DuplicateRecordError';
  }
}
