import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createOrder } from '../src/orders/createOrder.ts';
import { requestRefund } from '../src/payments/refunds.ts';
import { payOrder } from '../src/payments/charges.ts';
import { TEST_CARD_OK } from '../src/payments/fakeProvider.ts';
import { InvalidEventError, parseEvent } from '../src/webhooks/handler.ts';
import { SignatureError, signPayload, verifySignature } from '../src/webhooks/signature.ts';
import { deliver, lastEvent, orderInput, paidOrder, setup, WEBHOOK_SECRET } from '../testing/setup.ts';

const NOW = new Date('2026-12-02T10:00:00.000Z');
const BODY = JSON.stringify({ id: 'evt_1', type: 'charge.succeeded', data: { object: { id: 'ch_1' } } });

test('a correctly signed payload is accepted', () => {
  const header = signPayload(BODY, WEBHOOK_SECRET, NOW);

  assert.doesNotThrow(() => verifySignature(BODY, header, WEBHOOK_SECRET, NOW));
});

test('a payload changed after signing is rejected', () => {
  const header = signPayload(BODY, WEBHOOK_SECRET, NOW);

  assert.throws(() => verifySignature(BODY.replace('ch_1', 'ch_2'), header, WEBHOOK_SECRET, NOW), SignatureError);
});

test('a signature older than five minutes is rejected', () => {
  const header = signPayload(BODY, WEBHOOK_SECRET, new Date(NOW.getTime() - 6 * 60 * 1000));

  assert.throws(() => verifySignature(BODY, header, WEBHOOK_SECRET, NOW), /tolerance/);
});

test('a body that is not a provider event is rejected', () => {
  assert.throws(() => parseEvent('{"hello":"world"}'), InvalidEventError);
  assert.throws(() => parseEvent('not json'), InvalidEventError);
});

test('a charge.succeeded event marks the order paid', async () => {
  const ctx = setup();
  const order = await createOrder(ctx.deps, orderInput());
  // The checkout request is lost after the charge, so only the webhook tells us about it.
  await ctx.provider.createCharge({
    amountCents: order.totalCents,
    currency: order.currency,
    paymentMethod: TEST_CARD_OK,
    idempotencyKey: `charge-${order.id}`,
    metadata: { orderId: order.id },
  });

  await deliver(ctx, lastEvent(ctx, 'charge.succeeded'));

  const stored = await ctx.deps.store.orders.get(order.id);
  assert.equal(stored?.status, 'paid');
  assert.equal(stored?.chargeId, ctx.provider.charges[0].id);
});

test('a charge.succeeded event for an order already paid changes nothing', async () => {
  const ctx = setup();
  const order = await createOrder(ctx.deps, orderInput());
  const { order: paid } = await payOrder(ctx.deps, order.id, TEST_CARD_OK);

  await deliver(ctx, lastEvent(ctx, 'charge.succeeded'));

  assert.deepEqual(await ctx.deps.store.orders.get(order.id), paid);
});

test('a failed refund leaves the order unchanged', async () => {
  const ctx = setup();
  const order = await paidOrder(ctx);
  const refund = await requestRefund(ctx.deps, order.id, 2000, null);
  await deliver(ctx, lastEvent(ctx, 'refund.created'));

  await deliver(ctx, ctx.provider.settleRefund(refund.id, 'failed'));

  const [stored] = await ctx.deps.store.refunds.listForOrder(order.id);
  assert.equal(stored.status, 'failed');
  const after = await ctx.deps.store.orders.get(order.id);
  assert.equal(after?.status, 'paid');
  assert.equal(after?.refundedCents, 0);
});

test('events of types the service does not use are ignored', async () => {
  const ctx = setup();

  await assert.doesNotReject(
    deliver(ctx, parseEvent('{"id":"evt_x","type":"payout.paid","data":{"object":{"id":"po_1"}}}')),
  );
});
