'use strict';

const { version } = require('./package.json');
const { version: platformVersion } = require('zapier-platform-core');
const authentication = require('./authentication');
const { addAuthHeader, handleErrors } = require('./lib/http');
const { triggers } = require('./triggers/hooks');
const { dropdowns } = require('./triggers/dropdowns');
const creates = require('./creates');
const searches = require('./searches');

// Launch set. Zapier only publishes an integration once every VISIBLE trigger, action and search has a live Zap
// with a successful run, so 1.x launches with the parts sellers use most and keeps the rest hidden (still
// working for Zaps already built on them). Each one is un-hidden in a later version once it has live usage.
const LAUNCH = new Set([
  // triggers
  'inventory_quantity_changed',
  'sale_detected',
  'listing_created',
  // actions
  'create_inventory_item',
  'set_stock',
  // searches
  'find_inventory_item',
]);

/** Hide every visible part that is not in LAUNCH. Already-hidden parts (dropdown feeds) stay as they are. */
function launchOnly(parts) {
  return Object.fromEntries(
    Object.entries(parts).map(([key, part]) =>
      LAUNCH.has(key) || part.display?.hidden ? [key, part] : [key, { ...part, display: { ...part.display, hidden: true } }],
    ),
  );
}

module.exports = {
  version,
  platformVersion,
  // Every action and search normalizes its own input (lib/http compact/toNumber), so skip the platform's cleaning.
  flags: { cleanInputData: false },
  authentication,
  beforeRequest: [addAuthHeader],
  afterResponse: [handleErrors],
  triggers: { ...launchOnly(triggers), ...dropdowns },
  creates: launchOnly(creates),
  searches: launchOnly(searches),
};
