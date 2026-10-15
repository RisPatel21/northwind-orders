// Shared set-up for the tests in test/. Kept outside test/ so the runner does not treat it as a
// test file.
import type { ServiceDeps } from '../src/deps.ts';
import { FixedClock } from '../src/lib/clock.ts';
import { sequentialIds } from '../src/lib/ids.ts';
import { silentLogger } from '../src/lib/logger.ts';
import { createOrder } from '../src/orders/createOrder.ts';
import type { CreateOrderInput } from '../src/orders/createOrder.ts';
import { payOrder } from '../src/payments/charges.ts';
import { FakePaymentProvider, TEST_CARD_OK } from '../src/payments/fakeProvider.ts';
import { createMemoryStore } from '../src/store/memoryStore.ts';
import type { Order } from '../src/store/types.ts';
import { handleProviderEvent } from '../src/webhooks/handler.ts';
import type { ProviderEvent } from '../src/payments/provider.ts';

export const WEBHOOK_SECRET = 'test-signing-secret';

export interface TestContext {
  deps: ServiceDeps;
  provider: FakePaymentProvider;
  clock: FixedClock;
}

export function setup(now = '2026-12-02T10:00:00.000Z'): TestContext {
  const clock = new FixedClock(now);
  const ids = sequentialIds();
  const provider = new FakePaymentProvider({ ids, clock });
  const deps: ServiceDeps = { store: createMemoryStore(), provider, clock, ids, logger: silentLogger };
  return { deps, provider, clock };
}

export function orderInput(overrides: Partial<CreateOrderInput> = {}): CreateOrderInput {
  return {
    customerId: 'cus_0042',
    currency: 'USD',
    items: [
      { sku: 'MUG-STONE-12', name: 'Stoneware mug', unitPriceCents: 1800, quantity: 2 },
      { sku: 'TEA-SENCHA-100', name: 'Sencha, 100 g', unitPriceCents: 1400, quantity: 1 },
    ],
    shipping: { country: 'US', timeZone: 'America/Chicago' },
    ...overrides,
  };
}

// An order for 50.00 that has been paid. The charge events are already delivered.
export async function paidOrder(ctx: TestContext, overrides: Partial<CreateOrderInput> = {}): Promise<Order> {
  const order = await createOrder(ctx.deps, orderInput(overrides));
  const { order: paid } = await payOrder(ctx.deps, order.id, TEST_CARD_OK);
  return paid;
}

export function deliver(ctx: TestContext, event: ProviderEvent): Promise<void> {
  // Each delivery is a separate HTTP request, so the handler gets its own copy of the payload.
  return handleProviderEvent(ctx.deps, structuredClone(event));
}

export function lastEvent(ctx: TestContext, type: ProviderEvent['type']): ProviderEvent {
  const event = ctx.provider.events.findLast((e) => e.type === type);
  if (!event) {
    throw new Error(`no ${type} event`);
  }
  return event;
}
