'use strict';

const EVENTS = require('../lib/events.json');
const { url, listOf } = require('../lib/http');
const { verifySignature, getHeader } = require('../lib/signature');
const { outputFieldsFromSample } = require('../lib/fields');

/** `order.created` → `order_created` (Zapier keys are [a-zA-Z][a-zA-Z0-9_]*). */
const keyFor = (event) => event.replace(/\./g, '_');

/** Flattens a webhook envelope into one Zapier item, deduped on the event id. */
const toItem = (envelope) => ({
  ...(envelope.data || {}),
  id: envelope.id,
  eventType: envelope.type,
  eventCreated: envelope.created,
  ...(envelope.test ? { test: true } : {}),
});

const subscribe = (event) => async (z, bundle) => {
  // POST /v1/webhooks (createWebhook). Returns the signing secret once; Zapier
  // stores the whole response as bundle.subscribeData.
  const response = await z.request({
    url: url('/v1/webhooks'),
    method: 'POST',
    body: { url: bundle.targetUrl, events: [event], description: `Zapier: ${event}` },
  });
  return response.data;
};

const unsubscribe = async (z, bundle) => {
  const id = bundle.subscribeData && bundle.subscribeData.id;
  if (!id) return {};
  // DELETE /v1/webhooks/{id} (deleteWebhook).
  const response = await z.request({
    url: url(`/v1/webhooks/${encodeURIComponent(id)}`),
    method: 'DELETE',
    skipThrowForStatus: true,
  });
  // Already gone (deleted in the dashboard) is fine.
  if (response.status === 404) return {};
  if (response.status >= 400) response.throwForStatus();
  return response.data;
};

/**
 * Receives one delivery. When the subscription's secret and the raw body are
 * both available, the Crossly-Signature is verified and a forged, tampered or
 * stale (>5 min) delivery is dropped (returns no items).
 */
const receive = (event) => async (z, bundle) => {
  const secret = bundle.subscribeData && bundle.subscribeData.secret;
  const raw = bundle.rawRequest || {};
  const header = getHeader(raw.headers, 'Crossly-Signature');

  if (secret && typeof raw.content === 'string' && raw.content.length > 0) {
    if (!header || !verifySignature(raw.content, header, secret)) {
      z.console.log('Crossly: dropped a delivery with a missing or invalid Crossly-Signature');
      return [];
    }
  }

  let envelope = bundle.cleanedRequest || {};
  if ((!envelope || !envelope.type) && typeof raw.content === 'string') {
    try {
      envelope = JSON.parse(raw.content);
    } catch (e) {
      return [];
    }
  }
  // test.ping reaches every endpoint regardless of its event list; skip it and
  // anything that is not the event this trigger subscribed to.
  if (!envelope || envelope.type !== event) return [];
  return [toItem(envelope)];
};

const outputFieldsFor = (sample) => [
  { key: 'id', label: 'Event ID' },
  { key: 'eventType', label: 'Event Type' },
  { key: 'eventCreated', label: 'Event Created', type: 'datetime' },
  ...outputFieldsFromSample(sample.data).filter((f) => !['id', 'eventType', 'eventCreated'].includes(f.key)),
];

/**
 * Sample data while building a Zap. order.created and sale.detected read the
 * seller's real recent orders/sales (GET /v1/orders, GET /v1/sales) and map
 * them onto the webhook's field names; every other event uses the documented
 * sample payload (docs: api-webhooks event catalog).
 */
const performList = (event, sample) => async (z, bundle) => {
  const fallback = [toItem(sample)];
  if (event === 'order.created') {
    const response = await z.request({ url: url('/v1/orders'), params: { limit: 3 } });
    const rows = listOf(response.data);
    if (!rows.length) return fallback;
    return rows.map((o) => ({
      ...sample.data,
      orderId: o.id,
      platform: o.platform,
      platformOrderId: o.platformOrderId,
      salePrice: o.salePrice,
      platformFee: o.platformFee,
      buyerUsername: o.buyerUsername,
      inventoryItemId: o.inventoryItemId,
      listingId: o.listingId,
      sku: o.sku,
      quantity: o.quantity,
      lineItems: o.lineItems,
      status: o.status,
      id: `sample-${o.id}`,
      eventType: event,
      eventCreated: o.createdAt,
    }));
  }
  if (event === 'sale.detected') {
    const response = await z.request({ url: url('/v1/sales'), params: { limit: 3 } });
    const rows = listOf(response.data);
    if (!rows.length) return fallback;
    return rows.map((s) => ({
      saleId: s.id,
      orderId: s.orderId,
      inventoryItemId: s.inventoryItemId,
      platform: s.platform,
      platformOrderId: s.platformOrderId,
      salePrice: s.salePrice,
      platformFee: s.platformFee,
      netProfit: s.netProfit,
      detectedBy: s.detectedBy,
      id: `sample-${s.id}`,
      eventType: event,
      eventCreated: s.detectedAt,
    }));
  }
  return fallback;
};

const NOUNS = {
  sale: 'Sale', order: 'Order', refund: 'Refund', return: 'Return', listing: 'Listing',
  inventory: 'Inventory Item', offer: 'Offer', message: 'Message', connection: 'Connection',
  automation: 'Automation',
};

/**
 * What Zapier shows for each trigger, written to Zapier's naming conventions: a "New <Noun>" or "Updated <Noun>"
 * label and a one-sentence, present-tense description that starts "Triggers when" and names neither the app nor
 * the event. lib/events.json keeps the API's own event names and descriptions.
 */
const DISPLAY = {
  'sale.detected': ['New Sale', 'Triggers when a new sale is detected on any platform.'],
  'order.created': ['New Order', 'Triggers when a new order is created from a sale.'],
  'order.address_available': [
    'New Buyer Address',
    "Triggers when the buyer's shipping address becomes available after an order is created.",
  ],
  'order.shipped': [
    'New Shipped Order',
    'Triggers when an order ships, either marked as shipped or first scanned by the carrier.',
  ],
  'order.delivered': ['New Delivered Order', "Triggers when the carrier reports an order's package as delivered."],
  'order.cancelled': ['New Cancelled Order', 'Triggers when an order is cancelled before it ships.'],
  'order.refunded': ['New Order Refund', 'Triggers when an order is refunded in full or in part.'],
  'refund.issued': ['New Refund', 'Triggers when a refund is issued on a platform.'],
  'return.requested': ['New Return Request', 'Triggers when a buyer asks to return an order.'],
  'return.resolved': [
    'New Resolved Return',
    'Triggers when a return request is closed, whether refunded, not refunded, or withdrawn by the buyer.',
  ],
  'listing.created': ['New Listing', 'Triggers when a new listing is published on a platform.'],
  'listing.price_changed': [
    'Updated Listing Price',
    "Triggers when a listing's price changes for any reason, such as an edit, a repricing rule, or a bulk edit.",
  ],
  'listing.delisted': [
    'New Delisted Listing',
    'Triggers when a listing is taken down from a platform, on request or by the marketplace.',
  ],
  'inventory.quantity_changed': [
    'Updated Inventory Quantity',
    "Triggers when an item's stock quantity changes for any reason, such as a sale, return, or edit.",
  ],
  'offer.received': ['New Offer', 'Triggers when a buyer makes a new offer.'],
  'offer.accepted': ['New Accepted Offer', 'Triggers when an offer is accepted, by you or by an auto-respond rule.'],
  'offer.declined': ['New Declined Offer', 'Triggers when an offer is declined.'],
  'offer.countered': ['New Countered Offer', 'Triggers when an offer is countered.'],
  'message.received': ['New Message', 'Triggers when a buyer sends you a new message.'],
  'connection.disconnected': [
    'New Lost Connection',
    'Triggers when a platform connection is lost and syncing for it stops until you reconnect.',
  ],
  'automation.failed': ['New Failed Automation Run', 'Triggers when an automation run fails.'],
};

const triggers = {};
for (const [event, meta] of Object.entries(EVENTS)) {
  const key = keyFor(event);
  if (!DISPLAY[event]) throw new Error(`triggers/hooks.js: add a DISPLAY label and description for ${event}`);
  const [label, description] = DISPLAY[event];
  triggers[key] = {
    key,
    noun: NOUNS[event.split('.')[0]] || 'Event',
    display: { label, description },
    operation: {
      type: 'hook',
      performSubscribe: subscribe(event),
      performUnsubscribe: unsubscribe,
      perform: receive(event),
      performList: performList(event, meta.sample),
      sample: toItem(meta.sample),
      outputFields: outputFieldsFor(meta.sample),
    },
  };
}

module.exports = { triggers, keyFor, toItem };
