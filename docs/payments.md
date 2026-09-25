# Payments

Northwind Labs takes payments through Paystream. The service talks to Paystream through the
`PaymentProvider` interface (`src/payments/provider.ts`): `PaystreamClient` in production and
`FakePaymentProvider` locally and in tests.

## Charges

`POST /orders/:id/pay` charges the order total once. The request to Paystream carries the
idempotency key `charge-<order id>`, so a retried checkout request never charges twice. When
the charge succeeds the order becomes `paid` and keeps the charge id. A declined card leaves the
order in `pending_payment` and the API answers 402.

## Test cards (fake provider)

| Payment method | Result |
|---|---|
| `pm_card_visa` | Charge succeeds |
| `pm_card_declined` | Charge fails with `card_declined` |
