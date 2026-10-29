import express from 'express';
import type { NextFunction, Request, Response } from 'express';

import { presentDeliveryEstimate, presentOrder, presentRefund } from './api/presenters.ts';
import type { ServiceDeps } from './deps.ts';
import { isValidTimeZone } from './lib/dates.ts';
import { createOrder, OrderValidationError, parseCreateOrderInput } from './orders/createOrder.ts';
import { cancelOrder, getOrder, OrderStateError } from './orders/orderStatus.ts';
import { payOrder } from './payments/charges.ts';
import { PaymentProviderError } from './payments/provider.ts';
import { listRefunds, requestRefund, RefundRequestError } from './payments/refunds.ts';
import { carrierForCountry, defaultTimeZone, isShippingCountry } from './shipping/carriers.ts';
import { estimateDelivery } from './shipping/deliveryDate.ts';
import { RecordNotFoundError } from './store/types.ts';
import { handleProviderEvent, InvalidEventError, parseEvent } from './webhooks/handler.ts';
import { SIGNATURE_HEADER, SignatureError, verifySignature } from './webhooks/signature.ts';

export interface AppOptions {
  webhookSecret: string;
}

function localeOf(req: Request): string {
  const header = req.get('accept-language') ?? '';
  const first = header.split(',')[0]?.split(';')[0]?.trim();
  if (!first) {
    return 'en-US';
  }
  try {
    return Intl.getCanonicalLocales(first)[0] ?? 'en-US';
  } catch {
    return 'en-US';
  }
}

export function createApp(deps: ServiceDeps, options: AppOptions) {
  const app = express();

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Paystream signs the raw bytes, so this route must read the body before express.json does.
  app.post('/webhooks/paystream', express.text({ type: '*/*', limit: '256kb' }), async (req, res) => {
    const rawBody = typeof req.body === 'string' ? req.body : '';
    verifySignature(rawBody, req.get(SIGNATURE_HEADER), options.webhookSecret, deps.clock.now());
    await handleProviderEvent(deps, parseEvent(rawBody));
    res.json({ received: true });
  });

  app.use(express.json());

  app.post('/orders', async (req, res) => {
    const order = await createOrder(deps, parseCreateOrderInput(req.body));
    res.status(201).json(presentOrder(order, localeOf(req)));
  });

  app.get('/orders/:id', async (req, res) => {
    res.json(presentOrder(await getOrder(deps.store, req.params.id), localeOf(req)));
  });

  app.post('/orders/:id/pay', async (req, res) => {
    const paymentMethod = req.body?.paymentMethod;
    if (typeof paymentMethod !== 'string' || paymentMethod === '') {
      res.status(400).json({ error: 'paymentMethod is required' });
      return;
    }
    const { order, charge } = await payOrder(deps, req.params.id, paymentMethod);
    if (charge.status !== 'succeeded') {
      res.status(402).json({ error: 'payment declined', failureCode: charge.failureCode });
      return;
    }
    res.json(presentOrder(order, localeOf(req)));
  });

  app.post('/orders/:id/cancel', async (req, res) => {
    res.json(presentOrder(await cancelOrder(deps, req.params.id), localeOf(req)));
  });

  app.get('/orders/:id/refunds', async (req, res) => {
    res.json((await listRefunds(deps, req.params.id)).map(presentRefund));
  });

  app.post('/orders/:id/refunds', async (req, res) => {
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : null;
    const refund = await requestRefund(deps, req.params.id, req.body?.amountCents, reason);
    res.status(202).json({ providerRefundId: refund.id, status: refund.status, amountCents: refund.amountCents });
  });

  app.post('/checkout/delivery-estimate', (req, res) => {
    const country = req.body?.country;
    if (!isShippingCountry(country)) {
      res.status(400).json({ error: 'country must be a country we ship to' });
      return;
    }
    const timeZone = isValidTimeZone(req.body?.timeZone) ? req.body.timeZone : defaultTimeZone(country);
    const now = deps.clock.now();
    const estimate = estimateDelivery(now, carrierForCountry(country), timeZone);
    const shown = presentDeliveryEstimate(estimate, now, localeOf(req));
    deps.logger.info('delivery estimate shown', {
      country,
      timeZone,
      carrier: estimate.carrier.id,
      shipDate: shown.shipDate,
      deliveryDate: shown.deliveryDate,
      deliveredBy: shown.deliveredBy,
    });
    res.json(shown);
  });

  app.use((error: unknown, req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof OrderValidationError || error instanceof RefundRequestError || error instanceof InvalidEventError) {
      res.status(400).json({ error: error.message });
      return;
    }
    if (error instanceof SignatureError) {
      res.status(400).json({ error: 'invalid signature' });
      return;
    }
    if (error instanceof RecordNotFoundError) {
      res.status(404).json({ error: error.message });
      return;
    }
    if (error instanceof OrderStateError) {
      res.status(409).json({ error: error.message });
      return;
    }
    if (error instanceof PaymentProviderError) {
      res.status(502).json({ error: error.message, code: error.code });
      return;
    }
    deps.logger.error('request failed', { method: req.method, path: req.path, error: String(error) });
    res.status(500).json({ error: 'internal error' });
  });

  return app;
}
