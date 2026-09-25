import type { Clock } from './lib/clock.ts';
import type { IdGenerator } from './lib/ids.ts';
import type { Logger } from './lib/logger.ts';
import type { PaymentProvider } from './payments/provider.ts';
import type { Store } from './store/types.ts';

// Everything a use case needs from the outside world. Built once in server.ts; tests build
// their own with a fixed clock, predictable ids and the fake payment provider.
export interface ServiceDeps {
  store: Store;
  provider: PaymentProvider;
  clock: Clock;
  ids: IdGenerator;
  logger: Logger;
}
