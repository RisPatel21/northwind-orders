# Architecture

northwind-orders is a single Node.js service (TypeScript, run directly by Node 24+) with a small
HTTP API built on Express.

```
storefront / back office ──HTTP──▶ src/app.ts ──▶ use cases ──▶ Store (Postgres in production)
                                                     │
Paystream ◀──────── PaymentProvider ─────────────────┘
Paystream ──webhooks──▶ /webhooks/paystream ──▶ src/webhooks/handler.ts
```

## Layout

| Folder | Contents |
|---|---|
| `src/app.ts`, `src/server.ts` | Routes, error mapping, wiring of dependencies |
| `src/api/` | JSON shapes returned to the storefront and back office |
| `src/orders/` | Creating orders and moving them between statuses |
| `src/payments/` | Charges, refunds, the `PaymentProvider` interface, the Paystream client and its fake |
| `src/webhooks/` | Signature check and the handler for Paystream events |
| `src/shipping/` | Carriers per country and the delivery date rules |
| `src/store/` | Record types, the `Store` interface and the in-memory implementation |
| `src/lib/` | Clock, ids, money, dates, logging |
| `testing/` | Shared set-up for the tests |

## Conventions

- Use cases take a `ServiceDeps` object (`src/deps.ts`): store, payment provider, clock, id
  generator and logger. Nothing reads the system clock or generates random ids directly, so
  tests are deterministic.
- All storage goes through the async `Store` interface. The in-memory store resolves every call
  asynchronously and copies records in and out, as a database client would. Code must not assume
  that two store calls happen without anything in between: other requests run in the meantime.
- Money is integer minor units plus a currency. Never floats.
- Errors are typed (`OrderValidationError`, `OrderStateError`, `RefundRequestError`, ...) and
  mapped to HTTP status codes in one place, at the end of `src/app.ts`.
- Logs are JSON lines with `time`, `level`, `msg` and fields.

## Order statuses

```
pending_payment ──pay──▶ paid ──refund──▶ partially_refunded ──refund──▶ refunded
      │                    └──────────────── refund (full) ────────────────▲
      └──cancel──▶ cancelled
```

The order keeps `refundedCents`, the sum of its successful refunds.
