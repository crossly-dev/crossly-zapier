# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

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

[0.2.0]: https://github.com/crossly-dev/crossly-zapier/releases/tag/v0.2.0
[0.1.0]: https://github.com/crossly-dev/crossly-zapier/releases/tag/v0.1.0
