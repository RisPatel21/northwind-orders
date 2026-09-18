import type { ServiceDeps } from '../deps.ts';
import { isCurrency, sumCents } from '../lib/money.ts';
import type { Currency } from '../lib/money.ts';
import { isValidTimeZone } from '../lib/dates.ts';
import { carrierForCountry, defaultTimeZone, isShippingCountry } from '../shipping/carriers.ts';
import type { LineItem, Order } from '../store/types.ts';

export interface CreateOrderInput {
  customerId: string;
  currency: Currency;
  items: LineItem[];
  shipping: { country: string; timeZone?: string };
}

export class OrderValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OrderValidationError';
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseItem(value: unknown, index: number): LineItem {
  if (!isObject(value)) {
    throw new OrderValidationError(`items[${index}] must be an object`);
  }
  const { sku, name, unitPriceCents, quantity } = value;
  if (typeof sku !== 'string' || sku === '') {
    throw new OrderValidationError(`items[${index}].sku is required`);
  }
  if (typeof name !== 'string' || name === '') {
    throw new OrderValidationError(`items[${index}].name is required`);
  }
  if (typeof unitPriceCents !== 'number' || unitPriceCents < 0) {
    throw new OrderValidationError(`items[${index}].unitPriceCents must be a positive number`);
  }
  if (!Number.isSafeInteger(quantity) || (quantity as number) < 1) {
    throw new OrderValidationError(`items[${index}].quantity must be at least 1`);
  }
  return { sku, name, unitPriceCents, quantity: quantity as number };
}

// Checks a request body from POST /orders and returns it in the shape createOrder expects.
export function parseCreateOrderInput(body: unknown): CreateOrderInput {
  if (!isObject(body)) {
    throw new OrderValidationError('request body must be a JSON object');
  }
  if (typeof body.customerId !== 'string' || body.customerId === '') {
    throw new OrderValidationError('customerId is required');
  }
  if (!isCurrency(body.currency)) {
    throw new OrderValidationError('currency must be one of USD, INR, EUR, GBP');
  }
  if (!Array.isArray(body.items) || body.items.length === 0) {
    throw new OrderValidationError('an order needs at least one item');
  }
  if (!isObject(body.shipping) || !isShippingCountry(body.shipping.country)) {
    throw new OrderValidationError('shipping.country must be a country we ship to');
  }
  const timeZone = body.shipping.timeZone;
  if (timeZone !== undefined && !isValidTimeZone(timeZone)) {
    throw new OrderValidationError('shipping.timeZone must be an IANA time zone');
  }
  return {
    customerId: body.customerId,
    currency: body.currency,
    items: body.items.map(parseItem),
    shipping: { country: body.shipping.country, timeZone },
  };
}

export async function createOrder(deps: ServiceDeps, input: CreateOrderInput): Promise<Order> {
  if (input.items.length === 0) {
    throw new OrderValidationError('an order needs at least one item');
  }
  const now = deps.clock.now().toISOString();
  const country = input.shipping.country;
  const order: Order = {
    id: deps.ids.next('ord'),
    customerId: input.customerId,
    currency: input.currency,
    items: input.items.map((item) => ({ ...item })),
    totalCents: sumCents(input.items.map((item) => item.unitPriceCents * item.quantity)),
    refundedCents: 0,
    status: 'pending_payment',
    chargeId: null,
    shipping: {
      country,
      timeZone: input.shipping.timeZone ?? defaultTimeZone(country),
      carrierId: carrierForCountry(country).id,
    },
    createdAt: now,
    updatedAt: now,
  };
  await deps.store.orders.insert(order);
  deps.logger.info('order created', { orderId: order.id, totalCents: order.totalCents, currency: order.currency });
  return order;
}
