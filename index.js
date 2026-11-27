'use strict';

const { version } = require('./package.json');
const { version: platformVersion } = require('zapier-platform-core');
const authentication = require('./authentication');
const { addAuthHeader, handleErrors } = require('./lib/http');
const { triggers } = require('./triggers/hooks');
const creates = require('./creates');
const searches = require('./searches');

module.exports = {
  version,
  platformVersion,
  authentication,
  beforeRequest: [addAuthHeader],
  afterResponse: [handleErrors],
  triggers,
  creates,
  searches,
};
