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
        'Create one in Crossly under **Settings → API & developers → Personal Access Tokens** (it starts with `crossly_pat_`; see ' +
        '[how to create a token](https://crossly.net/docs/api-authentication)). ' +
        'Triggers need the `webhooks:write` scope; actions need the write scope of what they change ' +
        '(`listings:write`, `inventory:write`, `orders:write`).',
    },
  ],
  // GET /v1/me (operationId getMe): identity check — user, PAT scopes, plan.
  test: { url: url('/v1/me'), method: 'GET' },
  // Identifies the account, never the app: Zapier already shows the app name beside the label. GET /v1/me answers
  // a flat { userId, email, displayName, ... }; a { data: {...} } wrapper is read too. With nothing to show, the
  // label is empty.
  connectionLabel: (z, bundle) => {
    const body = bundle.inputData || {};
    const me = body.data && typeof body.data === 'object' && !Array.isArray(body.data) ? { ...body, ...body.data } : body;
    const pick = (v) => (typeof v === 'string' ? v.trim() : '');
    return pick(me.email) || pick(me.displayName) || pick(me.userId);
  },
};
