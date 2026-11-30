'use strict';

/** Base URL of the Crossly seller API (servers[0] in https://crossly.net/openapi/seller.json). */
const API_BASE = 'https://crossly.net/api';

/** Platform ids accepted by `platforms` (Crossly SDK `Platform` type + spec taxonomy enum). */
const PLATFORMS = [
  'poshmark', 'mercari', 'depop', 'grailed', 'vinted', 'whatnot', 'vestiaire', 'offerup',
  'facebook', 'ebay', 'etsy', 'shopify', 'amazon', 'walmart', 'curtsy',
];

/** Crossly's canonical inventory conditions (docs: api-inventory). */
const CONDITIONS = ['new_with_tags', 'new_without_tags', 'like_new', 'good_used', 'fair'];

/** The statuses PATCH /v1/orders/{id} accepts (the API's OrderStatusEnum). */
const ORDER_STATUSES = [
  'needs_fulfillment', 'label_purchased', 'shipped', 'in_transit', 'delivered', 'completed', 'disputed', 'refunded',
];

/**
 * Common carriers for tracking. The API takes any carrier name (a free string) and resolves these by name for
 * tracking updates, so the dropdown also allows a custom value.
 */
const CARRIERS = ['USPS', 'UPS', 'FedEx', 'DHL'];

/** How far a delivery's signed timestamp may drift from now (docs: 5 minutes). */
const SIGNATURE_TOLERANCE_SECONDS = 300;

module.exports = { API_BASE, PLATFORMS, CONDITIONS, ORDER_STATUSES, CARRIERS, SIGNATURE_TOLERANCE_SECONDS };
