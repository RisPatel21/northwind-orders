import { test } from 'node:test';
import assert from 'node:assert/strict';

import { FixedClock } from '../src/lib/clock.ts';
import { addDays, isValidTimeZone, isWeekend, localTimeOfDay, parseIsoDate, toIsoDate } from '../src/lib/dates.ts';
import { sequentialIds } from '../src/lib/ids.ts';
import { createLogger } from '../src/lib/logger.ts';
import { formatMoney, isAmount, sumCents } from '../src/lib/money.ts';

test('money is formatted in the currency and locale', () => {
  assert.equal(formatMoney(5000, 'USD'), '$50.00');
  assert.equal(formatMoney(180000, 'INR', 'en-IN'), '₹1,800.00');
  assert.equal(formatMoney(1999, 'EUR', 'de-DE'), '19,99 €');
});

test('amounts must be whole, non-negative numbers of minor units', () => {
  assert.equal(isAmount(1800), true);
  assert.equal(isAmount(0), true);
  assert.equal(isAmount(18.5), false);
  assert.equal(isAmount(-1), false);
  assert.equal(isAmount('1800'), false);
  assert.equal(sumCents([1800, 1800, 1400]), 5000);
});

test('calendar dates round-trip through ISO strings', () => {
  const date = parseIsoDate('2026-12-31');
  assert.equal(toIsoDate(date), '2026-12-31');
  assert.equal(toIsoDate(addDays(date, 1)), '2027-01-01');
  assert.throws(() => parseIsoDate('31/12/2026'));
});

test('Saturday and Sunday are weekend days', () => {
  assert.equal(isWeekend(parseIsoDate('2026-12-05')), true);
  assert.equal(isWeekend(parseIsoDate('2026-12-06')), true);
  assert.equal(isWeekend(parseIsoDate('2026-12-07')), false);
});

test('the local time of day follows the time zone', () => {
  const instant = new Date('2026-12-03T10:40:00Z');
  assert.deepEqual(localTimeOfDay(instant, 'Asia/Kolkata'), { hours: 16, minutes: 10 });
  assert.deepEqual(localTimeOfDay(instant, 'America/Los_Angeles'), { hours: 2, minutes: 40 });
  assert.deepEqual(localTimeOfDay(instant, 'Europe/London'), { hours: 10, minutes: 40 });
});

test('only IANA time zone names are accepted', () => {
  assert.equal(isValidTimeZone('Asia/Kolkata'), true);
  assert.equal(isValidTimeZone('Mars/Olympus'), false);
  assert.equal(isValidTimeZone(''), false);
});

test('sequential ids count per prefix', () => {
  const ids = sequentialIds();
  assert.deepEqual([ids.next('ord'), ids.next('ord'), ids.next('rf')], ['ord_0001', 'ord_0002', 'rf_0001']);
});

test('the logger writes one JSON line per entry at or above its level', () => {
  const lines: string[] = [];
  const logger = createLogger({ level: 'info', clock: new FixedClock('2026-12-02T10:00:00Z'), write: (l) => lines.push(l) });

  logger.debug('hidden');
  logger.child({ orderId: 'ord_0001' }).info('order paid', { chargeId: 'ch_0001' });

  assert.equal(lines.length, 1);
  assert.deepEqual(JSON.parse(lines[0]), {
    time: '2026-12-02T10:00:00.000Z',
    level: 'info',
    msg: 'order paid',
    orderId: 'ord_0001',
    chargeId: 'ch_0001',
  });
});
