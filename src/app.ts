import express from 'express';
import type { NextFunction, Request, Response } from 'express';

import { presentOrder } from './api/presenters.ts';
import type { ServiceDeps } from './deps.ts';
import { createOrder, OrderValidationError, parseCreateOrderInput } from './orders/createOrder.ts';
import { cancelOrder, getOrder, OrderStateError } from './orders/orderStatus.ts';
import { RecordNotFoundError } from './store/types.ts';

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

export function createApp(deps: ServiceDeps) {
  const app = express();

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use(express.json());

  app.post('/orders', async (req, res) => {
    const order = await createOrder(deps, parseCreateOrderInput(req.body));
    res.status(201).json(presentOrder(order, localeOf(req)));
  });

  app.get('/orders/:id', async (req, res) => {
    res.json(presentOrder(await getOrder(deps.store, req.params.id), localeOf(req)));
  });

  app.post('/orders/:id/cancel', async (req, res) => {
    res.json(presentOrder(await cancelOrder(deps, req.params.id), localeOf(req)));
  });

  app.use((error: unknown, req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof OrderValidationError) {
      res.status(400).json({ error: error.message });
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
    deps.logger.error('request failed', { method: req.method, path: req.path, error: String(error) });
    res.status(500).json({ error: 'internal error' });
  });

  return app;
}
