import express from 'express';

import type { Logger } from './lib/logger.ts';

export interface AppDeps {
  logger: Logger;
}

export function createApp(deps: AppDeps) {
  const app = express();
  app.use(express.json());

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use((error: unknown, req: express.Request, res: express.Response, _next: express.NextFunction) => {
    deps.logger.error('request failed', { method: req.method, path: req.path, error: String(error) });
    res.status(500).json({ error: 'internal error' });
  });

  return app;
}
