import { test } from 'node:test';
import assert from 'node:assert/strict';

import { presentDeliveryEstimate } from '../src/api/presenters.ts';
import { toIsoDate } from '../src/lib/dates.ts';
import { CARRIERS, carrierForCountry } from '../src/shipping/carriers.ts';
import { estimateDelivery, isPastCutoff } from '../src/shipping/deliveryDate.ts';

// December 2026: Tuesday 1, Wednesday 2, Thursday 3, Friday 4, Saturday 5, Monday 7.
const eurolink = CARRIERS.eurolink; // cut-off 15:00, 2 working days
const swiftline = CARRIERS.swiftline; // cut-off 16:00, 2 working days
const coastal = CARRIERS['coastal-parcel']; // cut-off 14:00, 3 working days

function estimate(nowIso: string, carrier = eurolink, timeZone = 'Europe/London') {
  const result = estimateDelivery(new Date(nowIso), carrier, timeZone);
  return { ship: toIsoDate(result.shipDate), delivery: toIsoDate(result.deliveryDate) };
}

test('an order before the cut-off ships the same day', () => {
  assert.deepEqual(estimate('2026-12-02T11:00:00Z'), { ship: '2026-12-02', delivery: '2026-12-04' });
});

test('an order after the cut-off ships the next working day', () => {
  assert.deepEqual(estimate('2026-12-02T16:30:00Z'), { ship: '2026-12-03', delivery: '2026-12-07' });
});

test('an order exactly at the cut-off ships the next working day', () => {
  assert.deepEqual(estimate('2026-12-02T15:00:00Z'), { ship: '2026-12-03', delivery: '2026-12-07' });
});

test('an order on Saturday ships on Monday', () => {
  assert.deepEqual(estimate('2026-12-05T12:00:00Z'), { ship: '2026-12-07', delivery: '2026-12-09' });
});

test('an order after the cut-off on Friday ships on Monday', () => {
  assert.deepEqual(estimate('2026-12-04T17:00:00Z'), { ship: '2026-12-07', delivery: '2026-12-09' });
});

test('delivery does not count the weekend as transit days', () => {
  // Ships Thursday, two working days: Friday and Monday.
  assert.deepEqual(estimate('2026-12-03T09:00:00Z'), { ship: '2026-12-03', delivery: '2026-12-07' });
});

test('the cut-off is in the customer local time', () => {
  // 15:30 and 16:10 in Kolkata (UTC+5:30); Swiftline's cut-off is 16:00.
  assert.equal(isPastCutoff(new Date('2026-12-03T10:00:00Z'), swiftline, 'Asia/Kolkata'), false);
  assert.equal(isPastCutoff(new Date('2026-12-03T10:40:00Z'), swiftline, 'Asia/Kolkata'), true);
  // 13:30 in Los Angeles (UTC-8) is before Coastal Parcel's 14:00 cut-off.
  assert.equal(isPastCutoff(new Date('2026-12-01T21:30:00Z'), coastal, 'America/Los_Angeles'), false);
});

test('a morning order in Kolkata ships the same day', () => {
  // Thursday 11:00 IST.
  assert.deepEqual(estimate('2026-12-03T05:30:00Z', swiftline, 'Asia/Kolkata'), {
    ship: '2026-12-03',
    delivery: '2026-12-07',
  });
});

test('an afternoon order in Kolkata after the cut-off ships the next day', () => {
  // Thursday 17:00 IST.
  assert.deepEqual(estimate('2026-12-03T11:30:00Z', swiftline, 'Asia/Kolkata'), {
    ship: '2026-12-04',
    delivery: '2026-12-08',
  });
});

test('a morning order in Los Angeles ships the same day', () => {
  // Tuesday 10:00 PST.
  assert.deepEqual(estimate('2026-12-01T18:00:00Z', coastal, 'America/Los_Angeles'), {
    ship: '2026-12-01',
    delivery: '2026-12-04',
  });
});

test('a Friday afternoon order in Los Angeles ships on Monday', () => {
  // Friday 15:00 PST.
  assert.deepEqual(estimate('2026-12-04T23:00:00Z', coastal, 'America/Los_Angeles'), {
    ship: '2026-12-07',
    delivery: '2026-12-10',
  });
});

test('each country is served by its regional carrier', () => {
  assert.equal(carrierForCountry('IN').id, 'swiftline');
  assert.equal(carrierForCountry('US').id, 'coastal-parcel');
  assert.equal(carrierForCountry('DE').id, 'eurolink');
});

test('checkout shows the ship day and the delivery date', () => {
  const now = new Date('2026-12-02T11:00:00Z');

  const shown = presentDeliveryEstimate(estimateDelivery(now, eurolink, 'Europe/London'), now, 'en-GB');

  assert.deepEqual(shown, {
    carrier: 'EuroLink Post',
    shipDate: '2026-12-02',
    deliveryDate: '2026-12-04',
    shipsLabel: 'Ships today',
    deliveredBy: 'Delivered by Fri 4 Dec',
  });
});

test('checkout names the weekday when the order ships after tomorrow', () => {
  const now = new Date('2026-12-04T17:00:00Z');

  const shown = presentDeliveryEstimate(estimateDelivery(now, eurolink, 'Europe/London'), now, 'en-US');

  assert.equal(shown.shipsLabel, 'Ships Monday');
  assert.equal(shown.deliveredBy, 'Delivered by Wed, Dec 9');
});
