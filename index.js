'use strict';

const { version } = require('./package.json');
const { version: platformVersion } = require('zapier-platform-core');
const authentication = require('./authentication');
const { addAuthHeader, handleErrors } = require('./lib/http');
const { triggers } = require('./triggers/hooks');
const { dropdowns } = require('./triggers/dropdowns');
const creates = require('./creates');
const searches = require('./searches');

module.exports = {
  version,
  platformVersion,
  // Every action and search normalizes its own input (lib/http compact/toNumber), so skip the platform's cleaning.
  flags: { cleanInputData: false },
  authentication,
  beforeRequest: [addAuthHeader],
  afterResponse: [handleErrors],
  triggers: { ...triggers, ...dropdowns },
  creates,
  searches,
};
