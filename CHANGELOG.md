# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [1.2.1] - 2026-12-29

### Fixed

- List fields (Colors, Tags, Image URLs, Platforms, Inventory Items) are untyped again, as in 1.1.2, so existing Zaps
  can be migrated. Zapier reads an untyped field as text already and treats the explicit type added in 1.2.0 as a
  breaking change.

## [1.2.0] - 2026-12-29

### Changed

- Naming aligned with Zapier's conventions, from Zapier's review. No trigger, action, search or field key changed,
  so existing Zaps keep working.
  - Trigger labels read "New …" or "Updated …": Sale Detected → New Sale, Listing Created → New Listing, Stock
    Changed → Updated Inventory Quantity, and the same for every hidden trigger (Order Created → New Order, Price
    Changed → Updated Listing Price, Offer Received → New Offer, Message Received → New Message, …).
  - Trigger descriptions are one present-tense sentence starting "Triggers when", without the product name or the
    event name.
  - Actions and searches: Set Stock → Update Inventory Quantity, Create Listing (Crosspost) → Create Listing, Find
    Listing by SKU → Find Listing, Find Inventory Item by SKU → Find Inventory Item, Find Order by ID → Find Order.
    Descriptions start with "Creates", "Updates", "Finds" and so on, and do not name the product.
  - Field help text is one sentence in sentence case, with no product name and no all-caps emphasis.
  - List fields (Colors, Tags, Image URLs, Platforms, Inventory Items) are typed as text fields that allow
    multiples.
- Connection label: the account email, else the display name, else the user ID. It is empty when the account has
  none of them, and no longer falls back to the product name.

## [1.1.3] - 2026-12-28

### Changed

- Zapier Platform core, schema and CLI 19.3.0 → 19.4.0.

## [1.1.2] - 2026-12-28

### Fixed

- Trigger descriptions read "Triggers when a new sale…" instead of "Triggers when A new sale…".
- The connection form names where a token is created: Settings → API & developers → Personal Access Tokens.

## [1.1.1] - 2026-11-30

### Fixed

- Webhook triggers: the `Crossly-Signature` check accepts any `v1=` value in the header. During a secret rotation
  Crossly sends `t=..,v1=<previous>,v1=<current>`; only the first `v1` was compared, so those deliveries were dropped.
  `t` must be digits and each `v1` 64 hex characters.
- **Add Tracking**: spaces are removed from the tracking number before it is sent.

## [1.1.0] - 2026-11-30

### Changed

- Launch set for the Zapier App Directory: Stock Changed, Sale Detected and Listing Created triggers, the Create Inventory Item and Set Stock actions and the Find Inventory Item search stay visible. Every other trigger, action and search is hidden for now (Zaps already using them keep working) and comes back in a later version once it has live usage, as Zapier requires for publishing.

## [1.0.0] - 2026-11-30

First version pushed to Zapier (integration `App252020`, private). `zapier validate` passes every integration check.

### Added

- ID dropdowns: *Listing* (Update / Delist Listing), *Inventory Item(s)* (Create Listing, Update Inventory Item,
  Set Stock), *Order* (Update Order, Add Tracking, Find Order by ID) and *Offer* (Respond to Offer, pending offers)
  are filled from your recent records by hidden list triggers. Mapping an ID from an earlier step still works.
- Typed trigger output fields: numbers, integers, booleans and datetimes are typed from the sample payload, nested
  objects are listed as `parent__child` fields and line items as `lineItems[]…`, with readable labels.
- `.zapierapprc` linking the repo to the registered integration; `v*` tags push to Zapier from CI.

### Changed

- Trigger descriptions start with "Triggers when …" as Zapier requires.
- **Create Listing**: the *Client Reference ID* field is now *Your Reference* (input key `clientReference`; still sent
  as `clientReferenceId`).
- The token help text links to the authentication docs.
- `flags.cleanInputData` is `false`: every action normalizes its own input.

## [0.2.0] - 2026-11-29

### Changed

- **Add Tracking**: *Carrier* is now required (the API rejects a request without it) and is a dropdown of USPS, UPS,
  FedEx and DHL that also accepts a custom carrier name. New optional *Label Cost* (dollars, counted as cost of sale).
- **Update Order**: *Status* is a dropdown of the 8 statuses the API accepts (`needs_fulfillment`, `label_purchased`,
  `shipped`, `in_transit`, `delivered`, `completed`, `disputed`, `refunded`). New optional *Tracking Number*,
  *Carrier* and *Label Cost* fields.

### Removed

- **Create / Update Inventory Item**: the *Description* and *Price* fields (`defaultDescription`, `defaultPrice`). The
  API no longer stores either on an inventory item and silently dropped them; set them on the listing instead.
- **Add Tracking**: the *Tracking URL* field, which the API ignored.

### Fixed

- README: Respond to Offer needs the `inbox:write` scope; documented the `fulfillment:write` scope for Add Tracking and
  shipping-only Update Order.

## [0.1.0] - 2026-11-27

### Added

- Personal Access Token authentication (`Authorization: Bearer`), tested with `GET /v1/me`.
- 21 instant REST hook triggers (`POST /v1/webhooks` / `DELETE /v1/webhooks/{id}`) for sales, orders, refunds,
  returns, listings, stock, offers, messages, lost connections and failed automations, with `Crossly-Signature`
  verification and a 5-minute replay window.
- Actions: Create Listing (Crosspost), Update Listing, Delist Listing, Create Inventory Item, Update Inventory Item,
  Set Stock, Update Order, Add Tracking, Respond to Offer.
- Searches: Find Listing by SKU, Find Inventory Item by SKU, Find Order by ID.
- Crossly error envelope mapping; `429` becomes a `ThrottledError` honouring `Retry-After`.
- CI (validate, tests, build) and a tag release with build provenance attestation.

[1.0.0]: https://github.com/crossly-dev/crossly-zapier/releases/tag/v1.0.0
[0.2.0]: https://github.com/crossly-dev/crossly-zapier/releases/tag/v0.2.0
[0.1.0]: https://github.com/crossly-dev/crossly-zapier/releases/tag/v0.1.0
