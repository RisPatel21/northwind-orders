import { test } from 'node:test';
import assert from 'node:assert/strict';

import { requestRefund } from '../src/payments/refunds.ts';
import { deliver, lastEvent, paidOrder, setup } from '../testing/setup.ts';
import type { TestContext } from '../testing/setup.ts';

// Refunds are recorded from Paystream's webhooks: refund.created when the refund is made,
// then refund.succeeded (or refund.failed) once the bank has processed it.

async function refundAndSettle(ctx: TestContext, orderId: string, amountCents: number) {
  const refund = await requestRefund(ctx.deps, orderId, amountCents, 'returned');
  const created = lastEvent(ctx, 'refund.created');
  const succeeded = ctx.provider.settleRefund(refund.id);
  return { refund, created, succeeded };
}

test('a single refund is recorded and marks the order refunded', async () => {
  const ctx = setup();
  const order = await paidOrder(ctx);
  const { created, succeeded } = await refundAndSettle(ctx, order.id, 5000);

  await deliver(ctx, created);
  await deliver(ctx, succeeded);

  const refunds = await ctx.deps.store.refunds.listForOrder(order.id);
  assert.equal(refunds.length, 1);
  assert.equal(refunds[0].status, 'succeeded');
  assert.equal(refunds[0].amountCents, 5000);
  const after = await ctx.deps.store.orders.get(order.id);
  assert.equal(after?.refundedCents, 5000);
  assert.equal(after?.status, 'refunded');
});

test('a partial refund marks the order partially refunded', async () => {
  const ctx = setup();
  const order = await paidOrder(ctx);
  const { created, succeeded } = await refundAndSettle(ctx, order.id, 1800);

  await deliver(ctx, created);
  await deliver(ctx, succeeded);

  const after = await ctx.deps.store.orders.get(order.id);
  assert.equal(after?.refundedCents, 1800);
  assert.equal(after?.status, 'partially_refunded');
});

test('two partial refunds that add up to the total mark the order refunded', async () => {
  const ctx = setup();
  const order = await paidOrder(ctx);

  for (const amount of [1800, 3200]) {
    const { created, succeeded } = await refundAndSettle(ctx, order.id, amount);
    await deliver(ctx, created);
    await deliver(ctx, succeeded);
  }

  const after = await ctx.deps.store.orders.get(order.id);
  assert.equal(after?.refundedCents, 5000);
  assert.equal(after?.status, 'refunded');
  assert.equal((await ctx.deps.store.refunds.listForOrder(order.id)).length, 2);
});

test('refunds on different orders are independent', async () => {
  const ctx = setup();
  const first = await paidOrder(ctx);
  const second = await paidOrder(ctx, { customerId: 'cus_0077' });
  const a = await refundAndSettle(ctx, first.id, 5000);
  const b = await refundAndSettle(ctx, second.id, 1400);

  await Promise.all([deliver(ctx, a.created), deliver(ctx, b.created)]);
  await Promise.all([deliver(ctx, a.succeeded), deliver(ctx, b.succeeded)]);

  const afterFirst = await ctx.deps.store.orders.get(first.id);
  const afterSecond = await ctx.deps.store.orders.get(second.id);
  assert.equal(afterFirst?.refundedCents, 5000);
  assert.equal(afterFirst?.status, 'refunded');
  assert.equal(afterSecond?.refundedCents, 1400);
  assert.equal(afterSecond?.status, 'partially_refunded');
  assert.equal((await ctx.deps.store.refunds.listForOrder(first.id)).length, 1);
  assert.equal((await ctx.deps.store.refunds.listForOrder(second.id)).length, 1);
});

// Paystream retries a webhook until it gets a 2xx answer, so the same event can arrive more
// than once, two deliveries can overlap, and events can arrive out of order (docs/payments.md).

test('a refund webhook delivered twice issues one refund', async () => {
  const ctx = setup();
  const order = await paidOrder(ctx);
  const { created, succeeded } = await refundAndSettle(ctx, order.id, 1800);

  await deliver(ctx, created);
  await deliver(ctx, succeeded);
  await deliver(ctx, succeeded);

  const refunds = await ctx.deps.store.refunds.listForOrder(order.id);
  assert.equal(refunds.length, 1);
  assert.equal(refunds[0].status, 'succeeded');
  const after = await ctx.deps.store.orders.get(order.id);
  assert.equal(after?.refundedCents, 1800);
  assert.equal(after?.status, 'partially_refunded');
});

test('two concurrent deliveries of the same refund event issue one refund', async () => {
  const ctx = setup();
  const order = await paidOrder(ctx);
  const { created, succeeded } = await refundAndSettle(ctx, order.id, 1800);

  await Promise.all([deliver(ctx, created), deliver(ctx, created)]);
  await Promise.all([deliver(ctx, succeeded), deliver(ctx, succeeded)]);

  const refunds = await ctx.deps.store.refunds.listForOrder(order.id);
  assert.equal(refunds.length, 1);
  assert.equal(refunds[0].status, 'succeeded');
  const after = await ctx.deps.store.orders.get(order.id);
  assert.equal(after?.refundedCents, 1800);
  assert.equal(after?.status, 'partially_refunded');
});

test('refund.succeeded arriving before refund.created ends with one succeeded refund', async () => {
  const ctx = setup();
  const order = await paidOrder(ctx);
  const { created, succeeded } = await refundAndSettle(ctx, order.id, 5000);

  await deliver(ctx, succeeded);
  await deliver(ctx, created);

  const refunds = await ctx.deps.store.refunds.listForOrder(order.id);
  assert.equal(refunds.length, 1);
  assert.equal(refunds[0].status, 'succeeded');
  const after = await ctx.deps.store.orders.get(order.id);
  assert.equal(after?.refundedCents, 5000);
  assert.equal(after?.status, 'refunded');
});
