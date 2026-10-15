# Payments

Northwind Labs takes payments through Paystream. The service talks to Paystream through the
`PaymentProvider` interface (`src/payments/provider.ts`): `PaystreamClient` in production and
`FakePaymentProvider` locally and in tests.

## Charges

`POST /orders/:id/pay` charges the order total once. The request to Paystream carries the
idempotency key `charge-<order id>`, so a retried checkout request never charges twice. When
the charge succeeds the order becomes `paid` and keeps the charge id. A declined card leaves the
order in `pending_payment` and the API answers 402.

Paystream also sends `charge.succeeded`. If the checkout request was lost after the charge was
made, this event marks the order paid; if the order is already paid, the event changes nothing.

## Refunds

A refund can start in two places:

1. Support staff call `POST /orders/:id/refunds` from the back office (for a return, a damaged
   item, a goodwill gesture). The service checks the amount against what is left on the order
   and asks Paystream to refund it.
2. Finance refunds directly in the Paystream dashboard.

Either way, the service records refunds from Paystream's webhooks, so both kinds end up in the
same place:

| Event | Meaning | What the service does |
|---|---|---|
| `refund.created` | Paystream has accepted the refund; the bank has not processed it yet | Records the refund as `pending` |
| `refund.succeeded` | The money has gone back to the customer | Marks the refund `succeeded` and adds its amount to the order's `refundedCents`; the order becomes `partially_refunded` or `refunded` |
| `refund.failed` | The bank rejected the refund | Marks the refund `failed`; the order is unchanged |

A refund normally succeeds within minutes; some banks take a day.

## Webhooks

Endpoint: `POST /webhooks/paystream`.

- Every request carries a `Paystream-Signature` header: `t=<unix time>,v1=<hex>`, where `v1` is
  the HMAC-SHA256 of `<t>.<raw body>` with the endpoint's signing secret
  (`PAYSTREAM_WEBHOOK_SECRET`). The service rejects a missing or wrong signature, and one older
  than five minutes, with 400.
- Every event has a unique `id` (`evt_...`), a `type`, `createdAt` and `data.object`: the charge
  or refund as it was when the event was created.
- The service answers 200 once the event has been applied. Any other answer, or no answer within
  10 seconds, counts as a failure.

### Delivery guarantees

Paystream delivers each event **at least once**, not exactly once:

- **Retries.** After a failure Paystream retries with back-off for up to three days. A retry has
  the same event `id` and the same body.
- **Duplicates.** Paystream may deliver an event again even after a 200, for example when our
  answer was lost on the way back or during an incident on their side.
- **Concurrent deliveries.** A retry can start while the first delivery is still being handled,
  so two requests with the same event can be in the service at the same time, on different
  instances.
- **Order.** Events are not guaranteed to arrive in the order they were created. In particular
  `refund.succeeded` can arrive before `refund.created` for the same refund, for example when the
  first delivery of `refund.created` failed and is retried later.

Paystream's own guidance is that a webhook endpoint must give the same result however many times,
and in whatever order, the events arrive.

## Test cards (fake provider)

| Payment method | Result |
|---|---|
| `pm_card_visa` | Charge succeeds |
| `pm_card_declined` | Charge fails with `card_declined` |

In tests the fake keeps every event it would have sent in `provider.events`, and
`provider.settleRefund(id)` plays the bank confirming a refund. Tests deliver events to the
handler themselves, which lets them repeat or reorder deliveries.
