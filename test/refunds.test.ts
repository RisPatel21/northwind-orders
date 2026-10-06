import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createOrder } from '../src/orders/createOrder.ts';
import { requestRefund, RefundRequestError } from '../src/payments/refunds.ts';
import { orderInput, paidOrder, setup } from '../testing/setup.ts';

test('a refund request is sent to the provider for the given amount', async () => {
  const ctx = setup();
  const order = await paidOrder(ctx);

  const refund = await requestRefund(ctx.deps, order.id, 1800, 'damaged in transit');

  assert.equal(refund.status, 'pending');
  assert.equal(refund.amountCents, 1800);
  assert.equal(refund.chargeId, order.chargeId);
  assert.deepEqual(ctx.provider.refunds.map((r) => r.amountCents), [1800]);
});

test('a refund larger than the amount paid is rejected', async () => {
  const ctx = setup();
  const order = await paidOrder(ctx);

  await assert.rejects(requestRefund(ctx.deps, order.id, 5001, null), RefundRequestError);
  assert.equal(ctx.provider.refunds.length, 0);
});

test('a refund of zero is rejected', async () => {
  const ctx = setup();
  const order = await paidOrder(ctx);

  await assert.rejects(requestRefund(ctx.deps, order.id, 0, null), RefundRequestError);
});

test('an unpaid order cannot be refunded', async () => {
  const ctx = setup();
  const order = await createOrder(ctx.deps, orderInput());

  await assert.rejects(requestRefund(ctx.deps, order.id, 1000, null), /pending_payment/);
});
