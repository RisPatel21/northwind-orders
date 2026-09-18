// Shared set-up for the tests in test/. Kept outside test/ so the runner does not treat it as a
// test file.
import type { ServiceDeps } from '../src/deps.ts';
import { FixedClock } from '../src/lib/clock.ts';
import { sequentialIds } from '../src/lib/ids.ts';
import { silentLogger } from '../src/lib/logger.ts';
import { createOrder } from '../src/orders/createOrder.ts';
import type { CreateOrderInput } from '../src/orders/createOrder.ts';
import { createMemoryStore } from '../src/store/memoryStore.ts';

export interface TestContext {
  deps: ServiceDeps;
  clock: FixedClock;
}

export function setup(now = '2026-12-02T10:00:00.000Z'): TestContext {
  const clock = new FixedClock(now);
  const ids = sequentialIds();
  const deps: ServiceDeps = { store: createMemoryStore(), clock, ids, logger: silentLogger };
  return { deps, clock };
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
