import type { Order, OrderRepository, Refund, RefundRepository, Store } from './types.ts';
import { DuplicateRecordError, RecordNotFoundError } from './types.ts';

// Every call resolves asynchronously, like a query to the database would, and records are
// copied in and out so callers cannot change stored data without going through the store.
const roundTrip = () => Promise.resolve();

class MemoryOrderRepository implements OrderRepository {
  private readonly rows = new Map<string, Order>();

  async get(id: string): Promise<Order | null> {
    await roundTrip();
    const row = this.rows.get(id);
    return row ? structuredClone(row) : null;
  }

  async findByChargeId(chargeId: string): Promise<Order | null> {
    await roundTrip();
    for (const row of this.rows.values()) {
      if (row.chargeId === chargeId) {
        return structuredClone(row);
      }
    }
    return null;
  }

  async insert(order: Order): Promise<void> {
    await roundTrip();
    if (this.rows.has(order.id)) {
      throw new DuplicateRecordError('order', order.id);
    }
    this.rows.set(order.id, structuredClone(order));
  }

  async update(order: Order): Promise<void> {
    await roundTrip();
    if (!this.rows.has(order.id)) {
      throw new RecordNotFoundError('order', order.id);
    }
    this.rows.set(order.id, structuredClone(order));
  }
}

class MemoryRefundRepository implements RefundRepository {
  private readonly rows = new Map<string, Refund>();

  async findByProviderId(providerRefundId: string): Promise<Refund | null> {
    await roundTrip();
    for (const row of this.rows.values()) {
      if (row.providerRefundId === providerRefundId) {
        return structuredClone(row);
      }
    }
    return null;
  }

  async listForOrder(orderId: string): Promise<Refund[]> {
    await roundTrip();
    return [...this.rows.values()]
      .filter((row) => row.orderId === orderId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
      .map((row) => structuredClone(row));
  }

  async insert(refund: Refund): Promise<void> {
    await roundTrip();
    if (this.rows.has(refund.id)) {
      throw new DuplicateRecordError('refund', refund.id);
    }
    this.rows.set(refund.id, structuredClone(refund));
  }

  async update(refund: Refund): Promise<void> {
    await roundTrip();
    if (!this.rows.has(refund.id)) {
      throw new RecordNotFoundError('refund', refund.id);
    }
    this.rows.set(refund.id, structuredClone(refund));
  }
}

export function createMemoryStore(): Store {
  return {
    orders: new MemoryOrderRepository(),
    refunds: new MemoryRefundRepository(),
  };
}
