import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createOrder } from '../src/orders/createOrder.ts';
import { OrderStateError } from '../src/orders/orderStatus.ts';
import { payOrder } from '../src/payments/charges.ts';
import { TEST_CARD_DECLINED, TEST_CARD_OK } from '../src/payments/fakeProvider.ts';
import { orderInput, setup } from '../testing/setup.ts';

test('paying an order charges its total and marks it paid', async () => {
  const ctx = setup();
  const order = await createOrder(ctx.deps, orderInput());

  const { order: paid, charge } = await payOrder(ctx.deps, order.id, TEST_CARD_OK);

  assert.equal(charge.amountCents, 5000);
  assert.equal(charge.metadata.orderId, order.id);
  assert.equal(paid.status, 'paid');
  assert.equal(paid.chargeId, charge.id);
  assert.equal((await ctx.deps.store.orders.get(order.id))?.status, 'paid');
});

test('a declined card leaves the order awaiting payment', async () => {
  const ctx = setup();
  const order = await createOrder(ctx.deps, orderInput());

  const { order: after, charge } = await payOrder(ctx.deps, order.id, TEST_CARD_DECLINED);

  assert.equal(charge.status, 'failed');
  assert.equal(charge.failureCode, 'card_declined');
  assert.equal(after.status, 'pending_payment');
  assert.equal(after.chargeId, null);
});

test('an order cannot be paid twice', async () => {
  const ctx = setup();
  const order = await createOrder(ctx.deps, orderInput());
  await payOrder(ctx.deps, order.id, TEST_CARD_OK);

  await assert.rejects(payOrder(ctx.deps, order.id, TEST_CARD_OK), OrderStateError);
  assert.equal(ctx.provider.charges.length, 1);
});
