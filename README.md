# northwind-orders

Order and payments service for the Northwind Labs shop. It takes orders from the storefront,
charges them through our payment provider (Paystream), handles refunds and Paystream's webhooks,
and tells checkout when an order will be delivered.

## Run

```
npm ci
PAYSTREAM_WEBHOOK_SECRET=dev-only-secret npm start   # listens on PORT, default 3000
npm test
```

Requires Node.js 24 or later: the TypeScript files run directly, there is no build step.

Without `PAYSTREAM_API_KEY` and `PAYSTREAM_API_URL` the service uses an in-memory fake of
Paystream, so it runs locally without any accounts. Orders are kept in memory and are gone when
the process stops.

| Variable | Purpose |
|---|---|
| `PORT` | HTTP port, default 3000 |
| `LOG_LEVEL` | `debug`, `info` (default), `warn` or `error` |
| `PAYSTREAM_API_KEY`, `PAYSTREAM_API_URL` | Paystream credentials; both or neither |
| `PAYSTREAM_WEBHOOK_SECRET` | Signing secret of the webhook endpoint (required) |

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Liveness check |
| POST | `/orders` | Create an order |
| GET | `/orders/:id` | Read an order |
| POST | `/orders/:id/pay` | Charge the order. Body: `{ "paymentMethod": "pm_..." }` |
| POST | `/orders/:id/cancel` | Cancel an unpaid order |
| POST | `/orders/:id/refunds` | Refund part or all of a paid order. Body: `{ "amountCents": 1800, "reason": "..." }` |
| GET | `/orders/:id/refunds` | List the order's refunds |
| POST | `/checkout/delivery-estimate` | Delivery promise for checkout. Body: `{ "country": "US", "timeZone": "America/Los_Angeles" }` |
| POST | `/webhooks/paystream` | Paystream webhook endpoint (signed) |

Amounts are integers in minor units (cents, paise).

## Tests

`npm test` runs every file in `test/` with Node's built-in test runner. The tests need no network
and no database: they use the in-memory store, the fake Paystream, a fixed clock and predictable
ids (`testing/setup.ts`).

## More

- [docs/architecture.md](docs/architecture.md): how the code is laid out
- [docs/payments.md](docs/payments.md): charges, refunds and webhooks
- [docs/shipping.md](docs/shipping.md): cut-off times and delivery dates
