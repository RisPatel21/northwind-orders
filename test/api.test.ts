import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';

import { createApp } from '../src/app.ts';
import { signPayload } from '../src/webhooks/signature.ts';
import { lastEvent, orderInput, setup, WEBHOOK_SECRET } from '../testing/setup.ts';

// Wednesday 2 December 2026, 11:00 in London.
const ctx = setup('2026-12-02T11:00:00.000Z');
let server: Server;
let baseUrl: string;

before(async () => {
  server = createApp(ctx.deps, { webhookSecret: WEBHOOK_SECRET }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(() => {
  server.close();
});

function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  return fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

test('POST /orders creates an order', async () => {
  const res = await post('/orders', orderInput());

  assert.equal(res.status, 201);
  const body = (await res.json()) as { id: string; total: string; status: string };
  assert.equal(body.total, '$50.00');
  assert.equal(body.status, 'pending_payment');

  const fetched = await fetch(`${baseUrl}/orders/${body.id}`);
  assert.equal(fetched.status, 200);
});

test('POST /orders answers 400 for an invalid order', async () => {
  const res = await post('/orders', { ...orderInput(), currency: 'XYZ' });

  assert.equal(res.status, 400);
  assert.match(((await res.json()) as { error: string }).error, /currency/);
});

test('GET /orders/:id answers 404 for an unknown order', async () => {
  const res = await fetch(`${baseUrl}/orders/ord_9999`);

  assert.equal(res.status, 404);
});

test('POST /orders/:id/pay answers 402 when the card is declined', async () => {
  const created = (await (await post('/orders', orderInput())).json()) as { id: string };

  const res = await post(`/orders/${created.id}/pay`, { paymentMethod: 'pm_card_declined' });

  assert.equal(res.status, 402);
});

test('a refund requested through the API is listed once its webhooks arrive', async () => {
  const created = (await (await post('/orders', orderInput())).json()) as { id: string };
  assert.equal((await post(`/orders/${created.id}/pay`, { paymentMethod: 'pm_card_visa' })).status, 200);

  const requested = await post(`/orders/${created.id}/refunds`, { amountCents: 1400, reason: 'changed mind' });
  assert.equal(requested.status, 202);

  const event = JSON.stringify(lastEvent(ctx, 'refund.created'));
  const delivered = await post('/webhooks/paystream', event, {
    'paystream-signature': signPayload(event, WEBHOOK_SECRET, ctx.clock.now()),
  });
  assert.equal(delivered.status, 200);

  const refunds = (await (await fetch(`${baseUrl}/orders/${created.id}/refunds`)).json()) as { status: string }[];
  assert.deepEqual(refunds.map((r) => r.status), ['pending']);
});

test('POST /webhooks/paystream rejects an unsigned event', async () => {
  const res = await post('/webhooks/paystream', { id: 'evt_1', type: 'refund.created', data: { object: { id: 're_1' } } });

  assert.equal(res.status, 400);
});

test('POST /checkout/delivery-estimate returns the delivery promise', async () => {
  const res = await post(
    '/checkout/delivery-estimate',
    { country: 'GB', timeZone: 'Europe/London' },
    { 'accept-language': 'en-GB,en;q=0.8' },
  );

  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), {
    carrier: 'EuroLink Post',
    shipDate: '2026-12-02',
    deliveryDate: '2026-12-04',
    shipsLabel: 'Ships today',
    deliveredBy: 'Delivered by Fri 4 Dec',
  });
});

test('POST /checkout/delivery-estimate answers 400 for a country we do not ship to', async () => {
  const res = await post('/checkout/delivery-estimate', { country: 'BR' });

  assert.equal(res.status, 400);
});
