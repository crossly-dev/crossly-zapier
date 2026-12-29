'use strict';

const { url, listOf } = require('../lib/http');
const { DYNAMIC } = require('../triggers/dropdowns');

const findListing = {
  key: 'find_listing',
  noun: 'Listing',
  display: { label: 'Find Listing', description: 'Finds a listing by its exact SKU.' },
  operation: {
    inputFields: [{ key: 'sku', label: 'SKU', required: true, helpText: 'The exact SKU to look for.' }],
    // GET /v1/listings?sku= (listListings)
    perform: async (z, bundle) => {
      const response = await z.request({
        url: url('/v1/listings'),
        params: { sku: bundle.inputData.sku, limit: 25 },
      });
      return listOf(response.data);
    },
    sample: {
      id: '8b1d2e3f-4a5b-6c7d-8e9f-0a1b2c3d4e5f',
      title: 'Levis 501 Selvedge 32x32',
      sku: 'LEV-501-3232',
      price: '84.00',
      status: 'active',
    },
  },
};

const findInventoryItem = {
  key: 'find_inventory_item',
  noun: 'Inventory Item',
  display: { label: 'Find Inventory Item', description: 'Finds an inventory item by its exact SKU.' },
  operation: {
    inputFields: [{ key: 'sku', label: 'SKU', required: true, helpText: 'The exact SKU to look for.' }],
    // GET /v1/inventory?sku= (listInventory)
    perform: async (z, bundle) => {
      const response = await z.request({
        url: url('/v1/inventory'),
        params: { sku: bundle.inputData.sku, limit: 25 },
      });
      return listOf(response.data);
    },
    sample: {
      id: '3f4a7d9c-2b8e-4a1f-9c6d-1e2f3a4b5c6d',
      defaultTitle: 'Levis 501 Selvedge 32x32',
      sku: 'LEV-501-3232',
      quantityAvailable: 1,
      status: 'active',
    },
  },
};

const getOrder = {
  key: 'get_order',
  noun: 'Order',
  display: { label: 'Find Order', description: 'Finds an order by its ID.' },
  operation: {
    inputFields: [
      {
        key: 'id',
        label: 'Order',
        required: true,
        dynamic: DYNAMIC.order,
        helpText: 'Select an order, or map its ID from an earlier step.',
      },
    ],
    // GET /v1/orders/{id} (getOrder)
    perform: async (z, bundle) => {
      const response = await z.request({
        url: url(`/v1/orders/${encodeURIComponent(bundle.inputData.id)}`),
        skipThrowForStatus: true,
      });
      if (response.status === 404) return [];
      return response.data ? [response.data] : [];
    },
    sample: {
      id: '0a1b2c3d-4e5f-6789-abcd-ef0123456789',
      platform: 'poshmark',
      status: 'needs_fulfillment',
      salePrice: 84,
      sku: 'LEV-501-3232',
      quantity: 1,
    },
  },
};

module.exports = {
  [findListing.key]: findListing,
  [findInventoryItem.key]: findInventoryItem,
  [getOrder.key]: getOrder,
};
