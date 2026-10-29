# Shipping and delivery dates

Checkout shows each customer when their order will arrive, for example "Ships today ·
Delivered by Fri, Dec 11". The storefront asks `POST /checkout/delivery-estimate` with the
shipping country and the browser's time zone.

## Carriers

Each country is served from a regional fulfilment centre by one carrier
(`src/shipping/carriers.ts`):

| Countries | Carrier | Cut-off | Transit |
|---|---|---|---|
| IN | Swiftline Express | 16:00 | 2 working days |
| US, CA | Coastal Parcel | 14:00 | 3 working days |
| GB, IE, DE, FR, NL | EuroLink Post | 15:00 | 2 working days |

## Rules

1. **Cut-off.** An order placed before the carrier's cut-off on a working day leaves the
   fulfilment centre the same day. At or after the cut-off it leaves on the next working day.
   Cut-off times are in the customer's local time: "order by 4 pm for dispatch today" means 4 pm
   where the customer is.
2. **Weekends.** Fulfilment centres and carriers work Monday to Friday. An order placed on a
   Saturday or Sunday leaves on Monday, and transit days do not count Saturday or Sunday.
3. **Delivery date.** The ship day plus the carrier's transit days, counted in working days.
   Public holidays are not taken into account yet.

## Time zones

Customers see dates in their own time zone. "Today", "tomorrow" and the weekday all mean the
customer's calendar day: an order placed on Tuesday evening in Los Angeles is a Tuesday order.
Checkout sends the browser's IANA time zone (for example `Asia/Kolkata`); when it is missing or
invalid the service uses the default time zone of the shipping country.

## Examples

EuroLink Post, customer in London:

| Order placed | Ships | Delivered by |
|---|---|---|
| Wed 2 Dec, 11:00 | Wed 2 Dec | Fri 4 Dec |
| Wed 2 Dec, 16:30 | Thu 3 Dec | Mon 7 Dec |
| Fri 4 Dec, 17:00 | Mon 7 Dec | Wed 9 Dec |
| Sat 5 Dec, 12:00 | Mon 7 Dec | Wed 9 Dec |
