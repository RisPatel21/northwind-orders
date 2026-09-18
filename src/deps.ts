import type { Clock } from './lib/clock.ts';
import type { IdGenerator } from './lib/ids.ts';
import type { Logger } from './lib/logger.ts';
import type { Store } from './store/types.ts';

// Everything a use case needs from the outside world. Built once in server.ts; tests build
// their own with a fixed clock and predictable ids.
export interface ServiceDeps {
  store: Store;
  clock: Clock;
  ids: IdGenerator;
  logger: Logger;
}
