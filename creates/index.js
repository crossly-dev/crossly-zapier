'use strict';

const { url, compact, toNumber, idempotencyKey } = require('../lib/http');
const { PLATFORMS, CONDITIONS, ORDER_STATUSES, CARRIERS } = require('../lib/constants');
const { DYNAMIC } = require('../triggers/dropdowns');

const platformsField = (required, helpText) => ({
  key: 'platforms',
  label: 'Platforms',
  type: 'string',
  list: true,
  required,
  choices: PLATFORMS,
  helpText,
});

// No description or price: those are listing facts (one item can sell at different prices on different
// marketplaces) and POST/PATCH /v1/inventory drops them. Set them with Create Listing / Update Listing.
const inventoryFields = (titleRequired) => [
  { key: 'defaultTitle', label: 'Title', required: titleRequired, helpText: 'Between 1 and 140 characters.' },
  { key: 'originalPrice', label: 'Original Price (MSRP)', type: 'number' },
  { key: 'brand', label: 'Brand' },
  { key: 'size', label: 'Size' },
  { key: 'condition', label: 'Condition', choices: CONDITIONS },
  { key: 'color', label: 'Colors', type: 'string', list: true },
  { key: 'tags', label: 'Tags', type: 'string', list: true },
  { key: 'sku', label: 'SKU' },
  { key: 'quantity', label: 'Quantity', type: 'integer' },
  {
    key: 'images',
    label: 'Image URLs',
    type: 'string',
    list: true,
    helpText: "The https links to the item's photos, with the primary photo first.",
  },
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
    label: 'Create Listing',
    description: 'Creates a listing and crossposts it to the chosen marketplaces.',
  },
  operation: {
    inputFields: [
      platformsField(true, 'The marketplaces to post the listing to.'),
      {
        key: 'inventoryItemId',
        label: 'Inventory Item ID',
        dynamic: DYNAMIC.inventoryItem,
        helpText: 'The inventory item this listing sells, so the listing inherits its details and a sale updates its stock.',
      },
      { key: 'title', label: 'Title' },
      { key: 'description', label: 'Description', type: 'text' },
      { key: 'price', label: 'Price', type: 'number', helpText: 'The price in dollars.' },
      { key: 'images', label: 'Image URLs', type: 'string', list: true },
      { key: 'condition', label: 'Condition', choices: CONDITIONS },
      { key: 'brand', label: 'Brand' },
      { key: 'size', label: 'Size' },
      { key: 'sku', label: 'SKU' },
      {
        key: 'createInventoryItem',
        label: 'Also Create Inventory Item',
        type: 'boolean',
        helpText: 'When no inventory item is chosen, also creates one from these fields.',
      },
      {
        key: 'clientReference',
        label: 'Your Reference',
        helpText: 'Your own reference of up to 100 characters, which returns the existing listing instead of a duplicate when repeated.',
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
    description: 'Updates a listing and pushes the change to its live marketplace copies.',
  },
  operation: {
    inputFields: [
      { key: 'id', label: 'Listing', required: true, dynamic: DYNAMIC.listing, helpText: 'Select a listing, or map its ID from an earlier step.' },
      { key: 'price', label: 'Price', type: 'number' },
      { key: 'title', label: 'Title' },
      { key: 'description', label: 'Description', type: 'text' },
      platformsField(false, 'The marketplaces to update, or empty to update everywhere the listing is live.'),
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
    description: 'Removes a listing from every marketplace, or only from the chosen ones.',
  },
  operation: {
    inputFields: [
      { key: 'id', label: 'Listing', required: true, dynamic: DYNAMIC.listing, helpText: 'Select a listing, or map its ID from an earlier step.' },
      platformsField(false, 'The marketplaces to delist from, or empty to delist everywhere.'),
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
  display: { label: 'Create Inventory Item', description: 'Creates a new item in your inventory.' },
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
    description: 'Updates the details of an inventory item without changing its live listings.',
  },
  operation: {
    inputFields: [
      {
        key: 'id',
        label: 'Inventory Item',
        required: true,
        dynamic: DYNAMIC.inventoryItem,
        helpText: 'Select an inventory item, or map its ID from an earlier step.',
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
    label: 'Update Inventory Quantity',
    description: 'Updates the available stock of one or more inventory items by setting, increasing, or decreasing it.',
  },
  operation: {
    inputFields: [
      {
        key: 'ids',
        label: 'Inventory Items',
        type: 'string',
        list: true,
        required: true,
        dynamic: DYNAMIC.inventoryItem,
        helpText: 'Select one or more inventory items, or use a search step to find them by SKU.',
      },
      {
        key: 'mode',
        label: 'Mode',
        required: true,
        default: 'set',
        choices: ['set', 'increase', 'decrease'],
        helpText: 'Whether to set the stock to the quantity, or increase or decrease it by the quantity.',
      },
      {
        key: 'value',
        label: 'Quantity',
        type: 'integer',
        required: true,
        helpText: 'The available stock to set, or the amount to add or subtract.',
      },
      {
        key: 'syncMarketplaces',
        label: 'Sync Marketplaces',
        type: 'boolean',
        helpText: 'Whether to push the new stock to live listings, where anything that reaches 0 is delisted.',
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
      { key: 'id', label: 'Order', required: true, dynamic: DYNAMIC.order, helpText: 'Select an order, or map its ID from an earlier step.' },
      { key: 'status', label: 'Status', choices: ORDER_STATUSES },
      { key: 'notes', label: 'Notes', type: 'text', helpText: 'Up to 2000 characters.' },
      { key: 'trackingNumber', label: 'Tracking Number', helpText: 'Up to 100 characters.' },
      {
        key: 'carrier',
        label: 'Carrier',
        choices: CARRIERS,
        helpText: 'The carrier of the tracking number, either one from the list or another carrier name of up to 40 characters.',
      },
      {
        key: 'labelCost',
        label: 'Label Cost',
        type: 'number',
        helpText: 'What you paid for the postage in dollars, which is counted as a cost of the sale.',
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
    description: 'Adds a tracking number and carrier to an order and notifies the marketplace.',
  },
  operation: {
    inputFields: [
      { key: 'id', label: 'Order', required: true, dynamic: DYNAMIC.order, helpText: 'Select an order, or map its ID from an earlier step.' },
      { key: 'trackingNumber', label: 'Tracking Number', required: true, helpText: 'The tracking number, with or without spaces.' },
      {
        key: 'carrier',
        label: 'Carrier',
        required: true,
        choices: CARRIERS,
        helpText: 'A carrier from the list, or another carrier name.',
      },
      {
        key: 'labelCost',
        label: 'Label Cost',
        type: 'number',
        helpText: 'What you paid for the postage in dollars, which is counted as a cost of the sale.',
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
    description: "Accepts, declines, or counters a buyer's pending offer.",
  },
  operation: {
    inputFields: [
      { key: 'id', label: 'Offer', required: true, dynamic: DYNAMIC.offer, helpText: 'Select a pending offer, or map its ID from an earlier step.' },
      { key: 'action', label: 'Action', required: true, choices: ['accept', 'decline', 'counter'] },
      {
        key: 'counterCents',
        label: 'Counter Amount (cents)',
        type: 'integer',
        helpText: 'The counter amount in cents, such as 8900 for 89 dollars, which is required when countering.',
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
