import { createApp } from './app.ts';
import { systemClock } from './lib/clock.ts';
import { randomIds } from './lib/ids.ts';
import { createLogger, isLogLevel } from './lib/logger.ts';
import { createMemoryStore } from './store/memoryStore.ts';

const port = Number(process.env.PORT ?? 3000);
const logLevel = process.env.LOG_LEVEL;
const logger = createLogger({ level: isLogLevel(logLevel) ? logLevel : 'info', base: { service: 'northwind-orders' } });

const app = createApp({ store: createMemoryStore(), clock: systemClock, ids: randomIds, logger });

app.listen(port, () => {
  logger.info('listening', { port });
});
