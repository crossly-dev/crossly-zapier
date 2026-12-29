<p align="center">
  <a href="https://crossly.net"><img src="https://crossly.net/logo.png" alt="Crossly" height="64"></a>
</p>
<h1 align="center">Crossly for Zapier</h1>
<p align="center">Zapier integration for Crossly: instant triggers for sales, orders and offers, plus actions to crosspost, reprice and delist, for resellers.</p>
<p align="center">
  <a href="https://crossly.net"><img src="https://raw.githubusercontent.com/crossly-dev/.github/main/badges/official-integration.svg" alt="Official Crossly integration" height="28"></a><br>
  <a href="https://github.com/crossly-dev/crossly-zapier/actions/workflows/ci.yml"><img src="https://github.com/crossly-dev/crossly-zapier/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/crossly-dev/crossly-zapier/releases"><img src="https://img.shields.io/github/v/release/crossly-dev/crossly-zapier" alt="Release"></a>
  <a href="https://github.com/zapier/zapier-platform"><img src="https://img.shields.io/badge/zapier--platform--core-19.4.0-ff4f00" alt="Zapier Platform"></a>
  <a href="https://github.com/crossly-dev/crossly-zapier/blob/main/LICENSE"><img src="https://img.shields.io/github/license/crossly-dev/crossly-zapier" alt="License"></a>
</p>
<p align="center">
  <a href="https://crossly.net/docs">Docs</a> ·
  <a href="https://crossly.net/docs/api-webhooks">Guide</a> ·
  <a href="https://crossly.net/register">Free account</a> ·
  <a href="https://github.com/crossly-dev">All Crossly repos</a>
</p>

## Quick start

The integration authenticates with a Crossly **Personal Access Token**.

1. In Crossly open **Settings → API & developers → Personal Access Tokens** and create a token (it starts with `crossly_pat_`).
2. Give it the scopes your Zaps need:

   | Scope | Needed for |
   | --- | --- |
   | `webhooks:write` (+ `webhooks:read`) | every trigger (the integration registers one webhook per Zap) |
   | `orders:read`, `sales:read`, `listings:read`, `inventory:read`, `inbox:read` | receiving the matching events and the searches |
   | `listings:write` | Create / Update / Delist Listing |
   | `inventory:write` | Create / Update Inventory Item, Update Inventory Quantity |
   | `orders:write` | Update Order, Add Tracking |
   | `fulfillment:write` | Add Tracking, and Update Order for tracking number, carrier and a `shipped` / `in_transit` / `delivered` status only (the narrow scope for a shipping app; `orders:write` covers it) |
   | `inbox:write` | Respond to Offer |

3. In Zapier pick **Crossly**, choose *Connect a new account* and paste the token. Zapier checks it with
   `GET /v1/me` and labels the connection with your account email (or your display name or user ID when there is no email).

The token is sent as `Authorization: Bearer <token>` to `https://crossly.net/api`. It is stored by Zapier, never in
your Zap's data.

Then add a Crossly trigger or action to a Zap. The full list is under [Triggers](#triggers-instant-rest-hooks) and [Actions and searches](#actions-and-searches).

## Overview

A [Zapier Platform CLI](https://docs.zapier.com/platform/build-cli/overview) integration for
[Crossly](https://crossly.net), the multi-marketplace crossposting platform for resellers. List once,
sell on eBay, Poshmark, Mercari, Depop and more, and wire every sale, order, offer and stock change
into the rest of your Zaps.

- **21 instant triggers** (REST hooks): Crossly pushes the event to Zapier the moment it happens. No polling, no task burn.
- **9 actions**: crosspost a listing, reprice, delist, add inventory, update stock, update an order, add tracking, answer an offer.
- **3 searches**: find a listing or inventory item by SKU, get an order by id.

Every endpoint, field and event name comes from the public OpenAPI spec
([`https://crossly.net/openapi/seller.json`](https://crossly.net/openapi/seller.json)) and the
[API docs](https://crossly.net/docs). Request bodies the spec does not model are taken from the
endpoint's docs page.

## Triggers (instant, REST hooks)

Turning a Zap on calls `POST /v1/webhooks` with Zapier's hook URL and **only** that trigger's event; turning it off calls
`DELETE /v1/webhooks/{id}`. You will see the subscription (described `Zapier: <event>`) in
**Settings → API & developers → Webhooks**.

Every delivery is verified before it reaches your Zap: the `Crossly-Signature` header
(`t=<unix>,v1=<hex HMAC-SHA256 of "t.rawBody">`) is checked in constant time with the secret Crossly returned when the
webhook was created (any `v1=` may match, so deliveries during a secret rotation, which carry one `v1=` per secret,
pass), and anything forged, tampered with or older than 5 minutes is dropped. Each Zap item is the
event's `data` flattened, plus `id` (the event id, which Zapier dedupes on), `eventType` and `eventCreated`.

| Trigger | Key | Crossly event | Fires when |
| --- | --- | --- | --- |
| New Sale | `sale_detected` | `sale.detected` | A new sale is detected on any platform. |
| New Order | `order_created` | `order.created` | A new order is created from a sale. |
| New Buyer Address | `order_address_available` | `order.address_available` | The buyer's shipping address becomes available after an order is created. |
| New Shipped Order | `order_shipped` | `order.shipped` | An order ships, either marked as shipped or first scanned by the carrier. |
| New Delivered Order | `order_delivered` | `order.delivered` | The carrier reports an order's package as delivered. |
| New Cancelled Order | `order_cancelled` | `order.cancelled` | An order is cancelled before it ships. |
| New Order Refund | `order_refunded` | `order.refunded` | An order is refunded in full or in part. |
| New Refund | `refund_issued` | `refund.issued` | A refund is issued on a platform. |
| New Return Request | `return_requested` | `return.requested` | A buyer asks to return an order. |
| New Resolved Return | `return_resolved` | `return.resolved` | A return request is closed, whether refunded, not refunded, or withdrawn by the buyer. |
| New Listing | `listing_created` | `listing.created` | A new listing is published on a platform. |
| Updated Listing Price | `listing_price_changed` | `listing.price_changed` | A listing's price changes for any reason, such as an edit, a repricing rule, or a bulk edit. |
| New Delisted Listing | `listing_delisted` | `listing.delisted` | A listing is taken down from a platform, on request or by the marketplace. |
| Updated Inventory Quantity | `inventory_quantity_changed` | `inventory.quantity_changed` | An item's stock quantity changes for any reason, such as a sale, return, or edit. |
| New Offer | `offer_received` | `offer.received` | A buyer makes a new offer. |
| New Accepted Offer | `offer_accepted` | `offer.accepted` | An offer is accepted, by you or by an auto-respond rule. |
| New Declined Offer | `offer_declined` | `offer.declined` | An offer is declined. |
| New Countered Offer | `offer_countered` | `offer.countered` | An offer is countered. |
| New Message | `message_received` | `message.received` | A buyer sends you a new message. |
| New Lost Connection | `connection_disconnected` | `connection.disconnected` | A platform connection is lost and syncing for it stops until you reconnect. |
| New Failed Automation Run | `automation_failed` | `automation.failed` | An automation run fails. |

**Sample data while building a Zap.** *New Order* and *New Sale* load your three most recent orders
(`GET /v1/orders`) or sales (`GET /v1/sales`) mapped onto the webhook's field names, falling back to the documented
sample when you have none. Every other trigger shows the documented sample payload from the
[event catalog](https://crossly.net/docs/api-webhooks#event-catalog) (`lib/events.json`). To see a real delivery,
press **Send test** on the webhook in Crossly, or call `POST /v1/webhooks/{id}/test` with `{"event": "<name>"}`.

## Actions and searches

| Zapier step | Type | Endpoint | operationId | Scope |
| --- | --- | --- | --- | --- |
| Create Listing | Action | `POST /v1/listings` | `createListing` | `listings:write` |
| Update Listing | Action | `PATCH /v1/listings/{id}` | `updateListing` | `listings:write` |
| Delist Listing | Action | `DELETE /v1/listings/{id}` | `deleteListing` | `listings:write` |
| Create Inventory Item | Action | `POST /v1/inventory` | `createInventory` | `inventory:write` |
| Update Inventory Item | Action | `PATCH /v1/inventory/{id}` | `updateInventory` | `inventory:write` |
| Update Inventory Quantity | Action | `POST /v1/inventory/bulk-quantity` | `createInventoryBulkQuantity` | `inventory:write` |
| Update Order | Action | `PATCH /v1/orders/{id}` | `updateOrder` | `orders:write` (or `fulfillment:write`, see above) |
| Add Tracking | Action | `POST /v1/orders/{id}/tracking` | `createOrderTracking` | `orders:write` or `fulfillment:write` |
| Respond to Offer | Action | `POST /v1/offers/{id}/respond` | `createOfferRespond` | `inbox:write` |
| Find Listing | Search | `GET /v1/listings?sku=` | `listListings` | `listings:read` |
| Find Inventory Item | Search | `GET /v1/inventory?sku=` | `listInventory` | `inventory:read` |
| Find Order | Search | `GET /v1/orders/{id}` | `getOrder` | `orders:read` |
| (connection test) | Auth | `GET /v1/me` | `getMe` | - |
| (trigger on / off) | Hook | `POST /v1/webhooks`, `DELETE /v1/webhooks/{id}` | `createWebhook`, `deleteWebhook` | `webhooks:write` |

Notes:

- **Create Listing** sends `{ platforms, inventoryItemId?, data: { title, description, price, images, condition, brand, size, sku }, createInventoryItem?, clientReferenceId? }`. Pass an *Inventory Item ID* so the listing inherits the item and the sale cascade can find it. Repeating *Your Reference* (sent as `clientReferenceId`) returns the existing listing instead of a duplicate.
- The *Listing*, *Inventory Item(s)*, *Order* and *Offer* fields are dropdowns of your recent records (hidden list
  triggers over `GET /v1/listings`, `/v1/inventory`, `/v1/orders` and `/v1/offers?status=pending`, which need the
  matching `:read` scope); you can still map an ID from an earlier step.
- **Update Listing** sends `{ changes, platforms? }`; leave *Platforms* empty to push everywhere the listing is live. **Update Inventory Item** does *not* touch live listings.
- **Create / Update Inventory Item** carry item facts only. Description and price are listing facts (one item can sell at different prices on different marketplaces): set them with Create Listing or Update Listing.
- **Update Order** sends any of `{ status, notes, trackingNumber, carrier, labelCost }`. *Status* is one of `needs_fulfillment`, `label_purchased`, `shipped`, `in_transit`, `delivered`, `completed`, `disputed`, `refunded`. *Label Cost* is what you paid for postage, in dollars, counted as cost of sale.
- **Add Tracking** sends `{ trackingNumber, carrier, labelCost? }`; *Carrier* is required. The dropdown offers USPS, UPS, FedEx and DHL; any other carrier name can be entered as a custom value.
- **Update Inventory Quantity** sets, increases or decreases the *available* stock of one or more items in a single write; live listings follow in the background, and anything reaching 0 is delisted.
- **Respond to Offer** acts on offers made on your **Crossly marketplace** listings (`GET /v1/offers`). Offers on other marketplaces arrive through the offer triggers but cannot be answered through the API.
- Create actions send an `Idempotency-Key`, so a Zapier retry does not create a second listing or item.

## Errors and rate limits

Crossly answers errors as `{ "error": { "code", "message" }, "correlationId" }`; the integration shows the message and
the correlation id in the Zap history. A `429` becomes a Zapier `ThrottledError` with Crossly's `Retry-After`, so Zapier
waits and retries instead of failing the run. Writes are the scarce bucket on the Free plan (15 / minute); see
[Rate limits](https://crossly.net/docs/api-rate-limits).

## Develop

Requires Node 22 and the Zapier CLI (`npm install -g zapier-platform-cli`).

```bash
git clone https://github.com/crossly-dev/crossly-zapier && cd crossly-zapier
npm install
npm test                       # jest + nock, no network
npx zapier-platform validate   # schema + (signed in) style checks
npx zapier-platform build      # build/build.zip, what `push` uploads
```

Layout: `index.js` (app definition), `authentication.js`, `triggers/hooks.js` (one REST hook trigger per entry in
`lib/events.json`), `creates/`, `searches/`, `lib/http.js` (auth header, error and 429 mapping),
`lib/signature.js` (webhook verification), `test/`.

CI (`.github/workflows/ci.yml`) runs `npm install`, `zapier-platform validate`, the tests and a build on every push
and pull request. Tagging `v*` runs `.github/workflows/release.yml`: it builds the zip, attests its build provenance,
attaches it to a GitHub Release and, when enabled, pushes it to Zapier. Check a release zip with:

```bash
gh attestation verify crossly-zapier-v1.1.1.zip -R crossly-dev/crossly-zapier
```

## Publishing to Zapier

The integration is registered as **Crossly** (id `252020`, key `App252020`, see `.zapierapprc`); its first Zapier
version is `1.0.0` (Zapier rejects a `0.x.y` version unless `0.(x-1).*` was pushed first, so the 0.x releases were
never pushed). One-time setup by a Crossly maintainer, already done:

1. `zapier login` (or `zapier login --sso`) with the Crossly Zapier developer account.
2. `zapier register "Crossly"` in this repo. It writes `.zapierapprc` with the integration id; commit that file.
3. `zapier deploykey` (or *Developer Platform → Settings → Deploy Keys*) and save it as the repo secret
   `ZAPIER_DEPLOY_KEY`; set the repo variable `ZAPIER_PUSH` to `true`. From then on every `v*` tag runs `zapier push`.
   By hand it is just `zapier push`.

A pushed version is **private**: share it with testers via `zapier users:add` or the invite link, and promote with
`zapier promote <version>` / `zapier migrate`.

To list the integration publicly in the Zapier App Directory:

1. Fill in the integration's branding (logo, description, homepage, category) and the auth help text in the Developer Platform.
2. Run `zapier validate` while signed in and fix every style-check error ([integration checks](https://docs.zapier.com/platform/publish/integration-checks-reference)).
3. Get live usage: Zapier requires the integration to have active users with live Zaps (currently at least 3 users with live Zaps) and every trigger/action tested.
4. Submit with *Publish → Submit for review* (or `zapier promote` then the publishing form). Zapier reviews the integration (typically 1–2 weeks), may request changes, and then releases it into **beta** in the App Directory; it leaves beta after it has been public and stable for a while (Zapier's criteria at the time).

Publishing requirements and timings change; see Zapier's [publishing guide](https://docs.zapier.com/platform/publish/public-integration).

## Links

- [Create a free Crossly account](https://crossly.net/register)
- [Webhooks guide](https://crossly.net/docs/api-webhooks)
- [All Crossly developer tools](https://github.com/crossly-dev)

## License

[MIT](https://github.com/crossly-dev/crossly-zapier/blob/main/LICENSE)

---

<p align="center">
  <a href="https://crossly.net"><img src="https://raw.githubusercontent.com/crossly-dev/.github/main/badges/crossly.svg" alt="Crossly"></a>
</p>
<p align="center">
  <b>Crossly</b>: list once, sell everywhere.<br>
  <a href="https://crossly.net">Website</a> · <a href="https://crossly.net/docs">API docs</a> · <a href="https://github.com/crossly-dev/crossly-sdk">SDK</a> · <a href="https://github.com/crossly-dev/crossly-cli">CLI</a> · <a href="https://github.com/crossly-dev/crossly-mcp">MCP</a> · <a href="https://github.com/crossly-dev">All repos</a>
</p>
