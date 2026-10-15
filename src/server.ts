import { createApp } from './app.ts';
import { systemClock } from './lib/clock.ts';
import { randomIds } from './lib/ids.ts';
import { createLogger, isLogLevel } from './lib/logger.ts';
import { FakePaymentProvider } from './payments/fakeProvider.ts';
import { PaystreamClient } from './payments/paystreamClient.ts';
import type { PaymentProvider } from './payments/provider.ts';
import { createMemoryStore } from './store/memoryStore.ts';

const port = Number(process.env.PORT ?? 3000);
const logLevel = process.env.LOG_LEVEL;
const logger = createLogger({ level: isLogLevel(logLevel) ? logLevel : 'info', base: { service: 'northwind-orders' } });

// Without Paystream credentials the service runs against the in-memory fake, which is what
// local development and the demo storefront use.
const apiKey = process.env.PAYSTREAM_API_KEY;
const baseUrl = process.env.PAYSTREAM_API_URL;
const provider: PaymentProvider =
  apiKey && baseUrl
    ? new PaystreamClient({ apiKey, baseUrl })
    : new FakePaymentProvider({ ids: randomIds, clock: systemClock });

const webhookSecret = process.env.PAYSTREAM_WEBHOOK_SECRET;
if (!webhookSecret) {
  logger.error('PAYSTREAM_WEBHOOK_SECRET is not set');
  process.exit(1);
}

const app = createApp(
  { store: createMemoryStore(), provider, clock: systemClock, ids: randomIds, logger },
  { webhookSecret },
);

app.listen(port, () => {
  logger.info('listening', { port, provider: provider instanceof PaystreamClient ? 'paystream' : 'fake' });
});
