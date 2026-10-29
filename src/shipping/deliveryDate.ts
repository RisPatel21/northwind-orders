import { addDays, isWeekend, localTimeOfDay, startOfDay } from '../lib/dates.ts';
import type { Carrier } from './carriers.ts';
import { parseCutoff } from './carriers.ts';

export interface DeliveryEstimate {
  carrier: Carrier;
  shipDate: Date;
  deliveryDate: Date;
}

export function isPastCutoff(now: Date, carrier: Carrier, timeZone: string): boolean {
  const local = localTimeOfDay(now, timeZone);
  const cutoff = parseCutoff(carrier.cutoff);
  return local.hours * 60 + local.minutes >= cutoff.hours * 60 + cutoff.minutes;
}

export function nextWorkingDay(date: Date): Date {
  let next = addDays(date, 1);
  while (isWeekend(next)) {
    next = addDays(next, 1);
  }
  return next;
}

export function addWorkingDays(date: Date, days: number): Date {
  let result = date;
  for (let i = 0; i < days; i += 1) {
    result = nextWorkingDay(result);
  }
  return result;
}

// Fulfilment centres and carriers work Monday to Friday. An order placed before the cut-off on
// a working day leaves the same day; otherwise it leaves on the next working day. See
// docs/shipping.md.
export function estimateDelivery(now: Date, carrier: Carrier, timeZone: string): DeliveryEstimate {
  const today = startOfDay(now);
  const shipDate = isWeekend(today) || isPastCutoff(now, carrier, timeZone) ? nextWorkingDay(today) : today;
  return { carrier, shipDate, deliveryDate: addWorkingDays(shipDate, carrier.transitDays) };
}
