'use strict';

const crypto = require('node:crypto');
const nock = require('nock');
const zapier = require('zapier-platform-core');

const App = require('../index');
const EVENTS = require('../lib/events.json');
const { verifySignature, parseSignatureHeader, getHeader } = require('../lib/signature');

const appTester = zapier.createAppTester(App);
zapier.tools.env.inject();

const API = 'https://crossly.net';
const authData = { apiKey: 'crossly_pat_test_abcd1234_notarealtoken' };
const SECRET = 'whsec_test_secret';

const sign = (body, t = Math.floor(Date.now() / 1000), secret = SECRET) =>
  `t=${t},v1=${crypto.createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;

beforeAll(() => nock.disableNetConnect());
afterEach(() => nock.cleanAll());
afterAll(() => nock.enableNetConnect());

describe('app definition', () => {
  it('passes the Zapier schema', () => {
    // zapier-platform-schema ships with zapier-platform-core.
    const schema = require('zapier-platform-schema');
    const result = schema.validateAppDefinition(App);
    expect(result.errors.map((e) => e.stack)).toEqual([]);
  });

  it('has one REST hook trigger per documented event', () => {
    const keys = Object.keys(App.triggers);
    expect(keys).toHaveLength(Object.keys(EVENTS).length);
    for (const event of Object.keys(EVENTS)) {
      const trigger = App.triggers[event.replace(/\./g, '_')];
      expect(trigger.operation.type).toBe('hook');
      expect(trigger.operation.sample.eventType).toBe(event);
    }
  });
});

describe('authentication', () => {
  it('tests the token with GET /v1/me and sends it as a bearer token', async () => {
    const scope = nock(API, { reqheaders: { authorization: `Bearer ${authData.apiKey}` } })
      .get('/api/v1/me')
      .reply(200, { userId: 'u1', email: 'seller@example.com', scopes: ['listings:read'] });
    const result = await appTester(App.authentication.test, { authData });
    expect(result.email).toBe('seller@example.com');
    scope.done();
  });

  it('labels the connection with the account email', async () => {
    const label = await appTester(App.authentication.connectionLabel, {
      authData,
      inputData: { email: 'seller@example.com', userId: 'u1' },
    });
    expect(label).toBe('seller@example.com');
  });

  it('surfaces the Crossly error envelope on 401', async () => {
    nock(API)
      .get('/api/v1/me')
      .reply(401, { error: { code: 'unauthorized', message: 'Invalid token' }, correlationId: 'c-1' });
    await expect(appTester(App.authentication.test, { authData })).rejects.toThrow(/Invalid token/);
  });
});

describe('REST hook triggers', () => {
  const trigger = App.triggers.order_created.operation;

  it('subscribes with POST /v1/webhooks for exactly its event', async () => {
    const scope = nock(API)
      .post('/api/v1/webhooks', (body) => {
        expect(body).toEqual({
          url: 'https://hooks.zapier.com/abc',
          events: ['order.created'],
          description: 'Zapier: order.created',
        });
        return true;
      })
      .reply(200, { id: 'wh-1', secret: SECRET, url: 'https://hooks.zapier.com/abc', events: ['order.created'], enabled: true });
    const result = await appTester(trigger.performSubscribe, { authData, targetUrl: 'https://hooks.zapier.com/abc' });
    expect(result).toMatchObject({ id: 'wh-1', secret: SECRET });
    scope.done();
  });

  it('unsubscribes with DELETE /v1/webhooks/{id} and tolerates 404', async () => {
    const scope = nock(API).delete('/api/v1/webhooks/wh-1').reply(200, { ok: true });
    await expect(appTester(trigger.performUnsubscribe, { authData, subscribeData: { id: 'wh-1' } })).resolves.toEqual({ ok: true });
    scope.done();
    nock(API).delete('/api/v1/webhooks/wh-2').reply(404, { error: { code: 'not_found', message: 'gone' } });
    await expect(appTester(trigger.performUnsubscribe, { authData, subscribeData: { id: 'wh-2' } })).resolves.toEqual({});
  });

  const envelope = { ...EVENTS['order.created'].sample, id: 'evt-1' };
  const content = JSON.stringify(envelope);

  it('accepts a correctly signed delivery and flattens it', async () => {
    const items = await appTester(trigger.perform, {
      authData,
      subscribeData: { id: 'wh-1', secret: SECRET },
      cleanedRequest: envelope,
      rawRequest: { headers: { 'Http-Crossly-Signature': sign(content) }, content },
    });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ id: 'evt-1', eventType: 'order.created', orderId: envelope.data.orderId });
  });

  it('drops a delivery with a bad signature', async () => {
    const items = await appTester(trigger.perform, {
      authData,
      subscribeData: { id: 'wh-1', secret: SECRET },
      cleanedRequest: envelope,
      rawRequest: { headers: { 'Http-Crossly-Signature': sign(content, undefined, 'wrong') }, content },
    });
    expect(items).toEqual([]);
  });

  it('drops a stale (replayed) delivery', async () => {
    const old = Math.floor(Date.now() / 1000) - 3600;
    const items = await appTester(trigger.perform, {
      authData,
      subscribeData: { id: 'wh-1', secret: SECRET },
      cleanedRequest: envelope,
      rawRequest: { headers: { 'Http-Crossly-Signature': sign(content, old) }, content },
    });
    expect(items).toEqual([]);
  });

  it('ignores test.ping and other event types', async () => {
    const ping = JSON.stringify({ id: 'evt-2', type: 'test.ping', created: '2026-01-01T00:00:00Z', data: {} });
    const items = await appTester(trigger.perform, {
      authData,
      subscribeData: { id: 'wh-1', secret: SECRET },
      cleanedRequest: JSON.parse(ping),
      rawRequest: { headers: { 'crossly-signature': sign(ping) }, content: ping },
    });
    expect(items).toEqual([]);
  });

  it('performList for a webhook-only event returns the documented sample', async () => {
    const items = await appTester(App.triggers.offer_received.operation.performList, { authData });
    expect(items[0]).toMatchObject({ eventType: 'offer.received', offerCents: 7500 });
  });

  it('performList for order.created reads recent orders', async () => {
    nock(API)
      .get('/api/v1/orders')
      .query({ limit: '3' })
      .reply(200, { data: [{ id: 'o-1', platform: 'ebay', status: 'needs_fulfillment', createdAt: '2026-01-01T00:00:00Z' }], pagination: { page: 1, limit: 3 } });
    const items = await appTester(trigger.performList, { authData });
    expect(items[0]).toMatchObject({ orderId: 'o-1', platform: 'ebay', eventType: 'order.created' });
  });
});

describe('creates', () => {
  it('create_listing posts platforms + data with an Idempotency-Key', async () => {
    const scope = nock(API)
      .matchHeader('idempotency-key', /^[0-9a-f-]{36}$/)
      .post('/api/v1/listings', {
        platforms: ['poshmark', 'mercari'],
        inventoryItemId: 'inv-1',
        data: { title: 'Levis 501', price: 84 },
      })
      .reply(200, { listing: { id: 'l-1' }, jobs: [{ platform: 'poshmark', jobId: 'j1' }], skipped: [] });
    const result = await appTester(App.creates.create_listing.operation.perform, {
      authData,
      inputData: { platforms: ['poshmark', 'mercari'], inventoryItemId: 'inv-1', title: 'Levis 501', price: '84' },
    });
    expect(result.listing.id).toBe('l-1');
    scope.done();
  });

  it('set_stock sends the bulk-quantity body', async () => {
    const scope = nock(API)
      .post('/api/v1/inventory/bulk-quantity', { ids: ['a', 'b'], mode: 'set', value: 3 })
      .reply(200, { affected: 2, skipped: 0 });
    const result = await appTester(App.creates.set_stock.operation.perform, {
      authData,
      inputData: { ids: ['a', 'b'], mode: 'set', value: '3' },
    });
    expect(result.affected).toBe(2);
    scope.done();
  });

  it('turns 429 into a ThrottledError honouring Retry-After', async () => {
    nock(API)
      .patch('/api/v1/listings/l-1')
      .reply(429, { error: { code: 'rate_limited', message: 'Rate limit exceeded. Try again in 12s.' }, correlationId: 'c-9' }, { 'Retry-After': '12' });
    let caught;
    try {
      await appTester(App.creates.update_listing.operation.perform, { authData, inputData: { id: 'l-1', price: '42' } });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeDefined();
    expect(caught.name).toBe('ThrottledError');
    expect(caught.message).toMatch(/Rate limit exceeded/);
    let parsed = {};
    try {
      parsed = JSON.parse(caught.message);
    } catch (e) {
      // older cores keep a plain message
    }
    expect(parsed.delay !== undefined ? parsed.delay : caught.delay).toBe(12);
  });
});

describe('searches', () => {
  it('find_listing looks up by exact SKU', async () => {
    const scope = nock(API)
      .get('/api/v1/listings')
      .query({ sku: 'LEV-501', limit: '25' })
      .reply(200, { data: [{ id: 'l-1', sku: 'LEV-501' }], pagination: { page: 1, limit: 25 } });
    const result = await appTester(App.searches.find_listing.operation.perform, { authData, inputData: { sku: 'LEV-501' } });
    expect(result).toEqual([{ id: 'l-1', sku: 'LEV-501' }]);
    scope.done();
  });

  it('get_order returns [] on 404', async () => {
    nock(API).get('/api/v1/orders/missing').reply(404, { error: { code: 'not_found', message: 'Order not found' } });
    const result = await appTester(App.searches.get_order.operation.perform, { authData, inputData: { id: 'missing' } });
    expect(result).toEqual([]);
  });
});

describe('signature helpers', () => {
  it('parses headers field-wise and looks them up case-insensitively', () => {
    expect(parseSignatureHeader('t=1700000000,v1=abc,v2=def')).toEqual({ t: 1700000000, v1: 'abc' });
    expect(parseSignatureHeader('garbage')).toBeNull();
    expect(getHeader({ 'HTTP-CROSSLY-SIGNATURE': 'x' }, 'Crossly-Signature')).toBe('x');
  });

  it('verifies only within tolerance', () => {
    const now = 1700000000;
    const header = sign('{"a":1}', now);
    expect(verifySignature('{"a":1}', header, SECRET, now + 299)).toBe(true);
    expect(verifySignature('{"a":1}', header, SECRET, now + 301)).toBe(false);
    expect(verifySignature('{"a":2}', header, SECRET, now)).toBe(false);
  });
});
