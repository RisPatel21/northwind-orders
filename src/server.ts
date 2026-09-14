import { createApp } from './app.ts';
import { createLogger, isLogLevel } from './lib/logger.ts';

const port = Number(process.env.PORT ?? 3000);
const logLevel = process.env.LOG_LEVEL;
const logger = createLogger({ level: isLogLevel(logLevel) ? logLevel : 'info', base: { service: 'northwind-orders' } });

const app = createApp({ logger });

app.listen(port, () => {
  logger.info('listening', { port });
});
