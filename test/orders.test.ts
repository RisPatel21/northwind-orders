import { test } from 'node:test';
import assert from 'node:assert/strict';

import { cancelOrder, OrderStateError } from '../src/orders/orderStatus.ts';
import { createOrder, OrderValidationError, parseCreateOrderInput } from '../src/orders/createOrder.ts';
import { orderInput, paidOrder, setup } from '../testing/setup.ts';

test('creating an order totals its line items', async () => {
  const { deps } = setup();

  const order = await createOrder(deps, orderInput());

  assert.equal(order.totalCents, 5000);
  assert.equal(order.refundedCents, 0);
  assert.equal(order.status, 'pending_payment');
  assert.deepEqual(await deps.store.orders.get(order.id), order);
});

test('an order picks the carrier for its country', async () => {
  const { deps } = setup();

  const order = await createOrder(deps, orderInput({ shipping: { country: 'IN', timeZone: 'Asia/Kolkata' } }));

  assert.equal(order.shipping.carrierId, 'swiftline');
});

test('an order without a time zone uses the default for its country', async () => {
  const { deps } = setup();

  const order = await createOrder(deps, orderInput({ shipping: { country: 'GB' } }));

  assert.equal(order.shipping.timeZone, 'Europe/London');
  assert.equal(order.shipping.carrierId, 'eurolink');
});

test('an order without items is rejected', () => {
  assert.throws(() => parseCreateOrderInput({ ...orderInput(), items: [] }), OrderValidationError);
});

test('an order with a fractional price is rejected', () => {
  const items = [{ sku: 'MUG-STONE-12', name: 'Stoneware mug', unitPriceCents: 18.5, quantity: 1 }];
  assert.throws(() => parseCreateOrderInput({ ...orderInput(), items }), /whole number of cents/);
});

test('an order to a country we do not ship to is rejected', () => {
  assert.throws(() => parseCreateOrderInput({ ...orderInput(), shipping: { country: 'BR' } }), OrderValidationError);
});

test('an unpaid order can be cancelled', async () => {
  const ctx = setup();
  const order = await createOrder(ctx.deps, orderInput());

  const cancelled = await cancelOrder(ctx.deps, order.id);

  assert.equal(cancelled.status, 'cancelled');
});

test('a paid order cannot be cancelled', async () => {
  const ctx = setup();
  const order = await paidOrder(ctx);

  await assert.rejects(cancelOrder(ctx.deps, order.id), OrderStateError);
});
