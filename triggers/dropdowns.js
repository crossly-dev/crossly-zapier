'use strict';

const { url, listOf } = require('../lib/http');

/**
 * Hidden polling triggers that feed the ID dropdowns of the actions and searches. Each one pages
 * through a list endpoint (100 rows per page) and adds a human `label` for the dropdown.
 */
const PAGE_SIZE = 100;

const money = (v) => (v === undefined || v === null || v === '' ? '' : `$${Number(v).toFixed(2)}`);
const join = (...parts) => parts.filter((p) => p !== undefined && p !== null && p !== '').join(' · ');

const dropdown = ({ key, noun, path, label, sample, paged = true, listKey = 'data', params = {} }) => ({
  key,
  noun,
  display: {
    label: `List ${noun}s`,
    description: `Lists ${noun.toLowerCase()}s to choose from in dropdown fields.`,
    hidden: true,
  },
  operation: {
    type: 'polling',
    canPaginate: paged,
    perform: async (z, bundle) => {
      const page = ((bundle.meta && bundle.meta.page) || 0) + 1;
      const response = await z.request({
        url: url(path),
        params: paged ? { ...params, page, limit: PAGE_SIZE } : { ...params, limit: 200 },
      });
      return listOf(response.data, listKey)
        .filter((row) => row && row.id)
        .map((row) => ({ ...row, label: label(row) || row.id }));
    },
    sample: { ...sample, label: label(sample) },
  },
});

const listListings = dropdown({
  key: 'list_listings',
  noun: 'Listing',
  path: '/v1/listings',
  label: (l) => join(l.title || l.name, l.sku && `SKU ${l.sku}`),
  sample: { id: '8b1d2e3f-4a5b-6c7d-8e9f-0a1b2c3d4e5f', title: 'Levis 501 Selvedge 32x32', sku: 'LEV-501-3232' },
});

const listInventoryItems = dropdown({
  key: 'list_inventory_items',
  noun: 'Inventory Item',
  path: '/v1/inventory',
  label: (i) => join(i.defaultTitle, i.sku && `SKU ${i.sku}`),
  sample: { id: '3f4a7d9c-2b8e-4a1f-9c6d-1e2f3a4b5c6d', defaultTitle: 'Levis 501 Selvedge 32x32', sku: 'LEV-501-3232' },
});

const listOrders = dropdown({
  key: 'list_orders',
  noun: 'Order',
  path: '/v1/orders',
  label: (o) => join(o.orderNumber || o.platformOrderId, o.platform, o.buyerUsername, money(o.salePrice)),
  sample: {
    id: '0a1b2c3d-4e5f-6789-abcd-ef0123456789',
    platform: 'poshmark',
    platformOrderId: '64f1c2a9e8b7d6c5b4a39281',
    buyerUsername: 'buyer123',
    salePrice: 84,
  },
});

const listOffers = dropdown({
  key: 'list_offers',
  noun: 'Offer',
  path: '/v1/offers',
  paged: false,
  listKey: 'offers',
  params: { status: 'pending' },
  label: (o) => join(money(o.amountCents === undefined ? undefined : o.amountCents / 100), o.status, o.message),
  sample: { id: '9a8b7c6d-5e4f-3a2b-1c0d-9e8f7a6b5c4d', status: 'pending', amountCents: 7500 },
});

const dropdowns = {
  [listListings.key]: listListings,
  [listInventoryItems.key]: listInventoryItems,
  [listOrders.key]: listOrders,
  [listOffers.key]: listOffers,
};

/** `dynamic` reference for an ID field: `<trigger>.id.label`. */
const DYNAMIC = {
  listing: 'list_listings.id.label',
  inventoryItem: 'list_inventory_items.id.label',
  order: 'list_orders.id.label',
  offer: 'list_offers.id.label',
};

module.exports = { dropdowns, DYNAMIC };
