'use strict';

const { url, compact, toNumber, idempotencyKey } = require('../lib/http');
const { PLATFORMS, CONDITIONS, ORDER_STATUSES, CARRIERS } = require('../lib/constants');
const { DYNAMIC } = require('../triggers/dropdowns');

const platformsField = (required, helpText) => ({
  key: 'platforms',
  label: 'Platforms',
  list: true,
  required,
  choices: PLATFORMS,
  helpText,
});

// No description or price: those are listing facts (one item can sell at different prices on different
// marketplaces) and POST/PATCH /v1/inventory drops them. Set them with Create Listing / Update Listing.
const inventoryFields = (titleRequired) => [
  { key: 'defaultTitle', label: 'Title', required: titleRequired, helpText: '1–140 characters.' },
  { key: 'originalPrice', label: 'Original Price (MSRP)', type: 'number' },
  { key: 'brand', label: 'Brand' },
  { key: 'size', label: 'Size' },
  { key: 'condition', label: 'Condition', choices: CONDITIONS },
  { key: 'color', label: 'Colors', list: true },
  { key: 'tags', label: 'Tags', list: true },
  { key: 'sku', label: 'SKU' },
  { key: 'quantity', label: 'Quantity', type: 'integer' },
  { key: 'images', label: 'Image URLs', list: true, helpText: 'HTTPS URLs; the first is the primary photo.' },
  { key: 'notes', label: 'Private Notes', type: 'text' },
];

const inventoryBody = (d) =>
  compact({
    defaultTitle: d.defaultTitle,
    originalPrice: toNumber(d.originalPrice),
    brand: d.brand,
    size: d.size,
    condition: d.condition,
    color: d.color,
    tags: d.tags,
    sku: d.sku,
    quantity: toNumber(d.quantity),
    images: d.images,
    notes: d.notes,
  });

const optionalBoolean = (v) => (v === undefined || v === null || v === '' ? undefined : v === true || v === 'true');

const LISTING_SAMPLE = {
  listing: { id: '8b1d2e3f-4a5b-6c7d-8e9f-0a1b2c3d4e5f' },
  jobs: [{ platform: 'poshmark', jobId: 'crosspost-8b1d2e3f-poshmark' }],
  skipped: [],
};
const INVENTORY_SAMPLE = {
  id: '3f4a7d9c-2b8e-4a1f-9c6d-1e2f3a4b5c6d',
  defaultTitle: 'Levis 501 Selvedge 32x32',
  sku: 'LEV-501-3232',
  quantity: 1,
  quantityAvailable: 1,
  status: 'active',
};
const ORDER_SAMPLE = {
  id: '0a1b2c3d-4e5f-6789-abcd-ef0123456789',
  platform: 'poshmark',
  status: 'shipped',
  trackingNumber: '9405511899561234567890',
  carrier: 'USPS',
};

const createListing = {
  key: 'create_listing',
  noun: 'Listing',
  display: {
    label: 'Create Listing (Crosspost)',
    description: 'Creates a listing and crossposts it to the chosen marketplaces.',
  },
  operation: {
    inputFields: [
      platformsField(true, 'Marketplaces to crosspost to (1–15).'),
      {
        key: 'inventoryItemId',
        label: 'Inventory Item ID',
        dynamic: DYNAMIC.inventoryItem,
        helpText: 'Recommended: the listing inherits the inventory item defaults and the sale cascade can find it.',
      },
      { key: 'title', label: 'Title' },
      { key: 'description', label: 'Description', type: 'text' },
      { key: 'price', label: 'Price', type: 'number', helpText: 'Dollars.' },
      { key: 'images', label: 'Image URLs', list: true },
      { key: 'condition', label: 'Condition', choices: CONDITIONS },
      { key: 'brand', label: 'Brand' },
      { key: 'size', label: 'Size' },
      { key: 'sku', label: 'SKU' },
      {
        key: 'createInventoryItem',
        label: 'Also Create Inventory Item',
        type: 'boolean',
        helpText: 'With no Inventory Item ID, also create the inventory item from these fields.',
      },
      {
        key: 'clientReference',
        label: 'Your Reference',
        helpText: 'Your own reference (up to 100 characters). Repeating it returns the existing listing instead of a duplicate.',
      },
    ],
    // POST /v1/listings (createListing)
    perform: async (z, bundle) => {
      const d = bundle.inputData;
      const body = compact({
        platforms: [].concat(d.platforms || []),
        inventoryItemId: d.inventoryItemId,
        createInventoryItem: optionalBoolean(d.createInventoryItem),
        clientReferenceId: d.clientReference,
      });
      body.data = compact({
        title: d.title,
        description: d.description,
        price: toNumber(d.price),
        images: d.images,
        condition: d.condition,
        brand: d.brand,
        size: d.size,
        sku: d.sku,
      });
      const response = await z.request({
        url: url('/v1/listings'),
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey() },
        body,
      });
      return response.data;
    },
    sample: LISTING_SAMPLE,
  },
};

const updateListing = {
  key: 'update_listing',
  noun: 'Listing',
  display: {
    label: 'Update Listing',
    description: 'Edits a listing and pushes the change to its live marketplace copies.',
  },
  operation: {
    inputFields: [
      { key: 'id', label: 'Listing', required: true, dynamic: DYNAMIC.listing, helpText: 'Pick a listing or map its Crossly listing ID.' },
      { key: 'price', label: 'Price', type: 'number' },
      { key: 'title', label: 'Title' },
      { key: 'description', label: 'Description', type: 'text' },
      platformsField(false, 'Only update these marketplaces. Leave empty to update everywhere the listing is live.'),
    ],
    // PATCH /v1/listings/{id} (updateListing)
    perform: async (z, bundle) => {
      const d = bundle.inputData;
      const changes = compact({ price: toNumber(d.price), title: d.title, description: d.description });
      if (!Object.keys(changes).length) {
        throw new z.errors.Error('Set at least one field to change.', 'no_changes', 400);
      }
      const response = await z.request({
        url: url(`/v1/listings/${encodeURIComponent(d.id)}`),
        method: 'PATCH',
        body: compact({ changes, platforms: d.platforms }),
      });
      return { id: d.id, ...response.data };
    },
    sample: { id: '8b1d2e3f-4a5b-6c7d-8e9f-0a1b2c3d4e5f', jobs: [], warnings: [] },
  },
};

const delistListing = {
  key: 'delist_listing',
  noun: 'Listing',
  display: {
    label: 'Delist Listing',
    description: 'Takes a listing down everywhere, or only on the chosen marketplaces.',
  },
  operation: {
    inputFields: [
      { key: 'id', label: 'Listing', required: true, dynamic: DYNAMIC.listing, helpText: 'Pick a listing or map its Crossly listing ID.' },
      platformsField(false, 'Only delist from these marketplaces. Leave empty to delist everywhere.'),
    ],
    // DELETE /v1/listings/{id}?platforms= (deleteListing)
    perform: async (z, bundle) => {
      const d = bundle.inputData;
      const platforms = [].concat(d.platforms || []).filter(Boolean);
      const response = await z.request({
        url: url(`/v1/listings/${encodeURIComponent(d.id)}`),
        method: 'DELETE',
        params: platforms.length ? { platforms: platforms.join(',') } : {},
      });
      return { id: d.id, ...response.data };
    },
    sample: { id: '8b1d2e3f-4a5b-6c7d-8e9f-0a1b2c3d4e5f', jobs: [] },
  },
};

const createInventoryItem = {
  key: 'create_inventory_item',
  noun: 'Inventory Item',
  display: { label: 'Create Inventory Item', description: 'Adds an item to your Crossly inventory.' },
  operation: {
    inputFields: inventoryFields(true),
    // POST /v1/inventory (createInventory)
    perform: async (z, bundle) => {
      const response = await z.request({
        url: url('/v1/inventory'),
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey() },
        body: inventoryBody(bundle.inputData),
      });
      return response.data;
    },
    sample: INVENTORY_SAMPLE,
  },
};

const updateInventoryItem = {
  key: 'update_inventory_item',
  noun: 'Inventory Item',
  display: {
    label: 'Update Inventory Item',
    description: 'Updates an inventory item. This does not push to live listings; use Update Listing for that.',
  },
  operation: {
    inputFields: [
      {
        key: 'id',
        label: 'Inventory Item',
        required: true,
        dynamic: DYNAMIC.inventoryItem,
        helpText: 'Pick an item or map its Crossly inventory item ID.',
      }, ...inventoryFields(false)],
    // PATCH /v1/inventory/{id} (updateInventory)
    perform: async (z, bundle) => {
      const body = inventoryBody(bundle.inputData);
      if (!Object.keys(body).length) {
        throw new z.errors.Error('Set at least one field to change.', 'no_changes', 400);
      }
      const response = await z.request({
        url: url(`/v1/inventory/${encodeURIComponent(bundle.inputData.id)}`),
        method: 'PATCH',
        body,
      });
      return { id: bundle.inputData.id, ...response.data };
    },
    sample: INVENTORY_SAMPLE,
  },
};

const setStock = {
  key: 'set_stock',
  noun: 'Stock',
  display: {
    label: 'Set Stock',
    description: 'Sets, increases or decreases available stock on one or more items; live listings follow.',
  },
  operation: {
    inputFields: [
      {
        key: 'ids',
        label: 'Inventory Items',
        list: true,
        required: true,
        dynamic: DYNAMIC.inventoryItem,
        helpText: 'Pick items or map Crossly inventory item IDs.',
      },
      { key: 'mode', label: 'Mode', required: true, default: 'set', choices: ['set', 'increase', 'decrease'] },
      {
        key: 'value',
        label: 'Quantity',
        type: 'integer',
        required: true,
        helpText: 'The AVAILABLE stock to set, or the amount to add or subtract.',
      },
      {
        key: 'syncMarketplaces',
        label: 'Sync Marketplaces',
        type: 'boolean',
        helpText: 'Push the new stock to live listings (anything reaching 0 is delisted).',
      },
    ],
    // POST /v1/inventory/bulk-quantity (createInventoryBulkQuantity)
    perform: async (z, bundle) => {
      const d = bundle.inputData;
      const response = await z.request({
        url: url('/v1/inventory/bulk-quantity'),
        method: 'POST',
        body: compact({
          ids: [].concat(d.ids || []),
          mode: d.mode,
          value: Number(d.value),
          syncMarketplaces: optionalBoolean(d.syncMarketplaces),
        }),
      });
      return response.data;
    },
    sample: { affected: 1, skipped: 0, bulkJobId: 'bulk-quantity-3f4a7d9c' },
  },
};

const updateOrder = {
  key: 'update_order',
  noun: 'Order',
  display: { label: 'Update Order', description: 'Updates the status, notes, tracking or label cost of an order.' },
  operation: {
    inputFields: [
      { key: 'id', label: 'Order', required: true, dynamic: DYNAMIC.order, helpText: 'Pick an order or map its Crossly order ID.' },
      { key: 'status', label: 'Status', choices: ORDER_STATUSES },
      { key: 'notes', label: 'Notes', type: 'text', helpText: 'Up to 2000 characters.' },
      { key: 'trackingNumber', label: 'Tracking Number', helpText: 'Up to 100 characters.' },
      {
        key: 'carrier',
        label: 'Carrier',
        choices: CARRIERS,
        helpText: 'The carrier of the tracking number. Pick one or enter another carrier name (up to 40 characters).',
      },
      {
        key: 'labelCost',
        label: 'Label Cost',
        type: 'number',
        helpText: 'What you paid for the postage, in dollars (0–10000). Counted as cost of sale.',
      },
    ],
    // PATCH /v1/orders/{id} (updateOrder)
    perform: async (z, bundle) => {
      const d = bundle.inputData;
      const body = compact({
        status: d.status,
        notes: d.notes,
        trackingNumber: d.trackingNumber,
        carrier: d.carrier,
        labelCost: toNumber(d.labelCost),
      });
      if (!Object.keys(body).length) {
        throw new z.errors.Error('Set at least one field to change.', 'no_changes', 400);
      }
      const response = await z.request({
        url: url(`/v1/orders/${encodeURIComponent(d.id)}`),
        method: 'PATCH',
        body,
      });
      return response.data;
    },
    sample: ORDER_SAMPLE,
  },
};

const addTracking = {
  key: 'add_tracking',
  noun: 'Tracking',
  display: {
    label: 'Add Tracking',
    description: 'Submits a tracking number and carrier for an order and notifies the marketplace.',
  },
  operation: {
    inputFields: [
      { key: 'id', label: 'Order', required: true, dynamic: DYNAMIC.order, helpText: 'Pick an order or map its Crossly order ID.' },
      { key: 'trackingNumber', label: 'Tracking Number', required: true, helpText: 'Spaces are removed.' },
      {
        key: 'carrier',
        label: 'Carrier',
        required: true,
        choices: CARRIERS,
        helpText: 'Pick one or enter another carrier name.',
      },
      {
        key: 'labelCost',
        label: 'Label Cost',
        type: 'number',
        helpText: 'What you paid for the postage, in dollars (0–10000). Counted as cost of sale.',
      },
    ],
    // POST /v1/orders/{id}/tracking (createOrderTracking)
    perform: async (z, bundle) => {
      const d = bundle.inputData;
      const response = await z.request({
        url: url(`/v1/orders/${encodeURIComponent(d.id)}/tracking`),
        method: 'POST',
        body: compact({
          trackingNumber: String(d.trackingNumber).replace(/\s+/g, ''),
          carrier: d.carrier,
          labelCost: toNumber(d.labelCost),
        }),
      });
      return { id: d.id, ...response.data };
    },
    sample: { id: '0a1b2c3d-4e5f-6789-abcd-ef0123456789', jobId: 'submit-tracking-0a1b2c3d-1748190771' },
  },
};

const respondToOffer = {
  key: 'respond_to_offer',
  noun: 'Offer',
  display: {
    label: 'Respond to Offer',
    description: 'Accepts, declines or counters a buyer offer on a Crossly marketplace listing.',
  },
  operation: {
    inputFields: [
      { key: 'id', label: 'Offer', required: true, dynamic: DYNAMIC.offer, helpText: 'Pick a pending offer or map its Crossly offer ID.' },
      { key: 'action', label: 'Action', required: true, choices: ['accept', 'decline', 'counter'] },
      {
        key: 'counterCents',
        label: 'Counter Amount (cents)',
        type: 'integer',
        helpText: 'Required when countering, for example 8900 for $89.00.',
      },
    ],
    // POST /v1/offers/{id}/respond (createOfferRespond)
    perform: async (z, bundle) => {
      const d = bundle.inputData;
      const countering = d.action === 'counter';
      if (countering && (d.counterCents === undefined || d.counterCents === '')) {
        throw new z.errors.Error('Counter Amount is required when countering.', 'invalid_input', 400);
      }
      const response = await z.request({
        url: url(`/v1/offers/${encodeURIComponent(d.id)}/respond`),
        method: 'POST',
        body: compact({ action: d.action, counterCents: countering ? Number(d.counterCents) : undefined }),
      });
      return { id: d.id, ...response.data };
    },
    sample: { id: '9a8b7c6d-5e4f-3a2b-1c0d-9e8f7a6b5c4d', ok: true, status: 'accepted' },
  },
};

module.exports = {
  [createListing.key]: createListing,
  [updateListing.key]: updateListing,
  [delistListing.key]: delistListing,
  [createInventoryItem.key]: createInventoryItem,
  [updateInventoryItem.key]: updateInventoryItem,
  [setStock.key]: setStock,
  [updateOrder.key]: updateOrder,
  [addTracking.key]: addTracking,
  [respondToOffer.key]: respondToOffer,
};
