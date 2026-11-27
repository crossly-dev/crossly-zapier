'use strict';

const { url } = require('./lib/http');

module.exports = {
  type: 'custom',
  fields: [
    {
      key: 'apiKey',
      label: 'Personal Access Token',
      type: 'password',
      required: true,
      helpText:
        'Create one in Crossly under **Settings → API & webhooks** (it starts with `crossly_pat_`). ' +
        'Triggers need the `webhooks:write` scope; actions need the write scope of what they change ' +
        '(`listings:write`, `inventory:write`, `orders:write`).',
    },
  ],
  // GET /v1/me (operationId getMe): identity check — user, PAT scopes, plan.
  test: { url: url('/v1/me'), method: 'GET' },
  connectionLabel: (z, bundle) => {
    const me = bundle.inputData || {};
    return me.email || me.displayName || me.userId || 'Crossly';
  },
};
