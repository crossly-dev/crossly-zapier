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
  // Schema validation of the compiled app runs in CI via `zapier-platform validate`.

  it('has one REST hook trigger per documented event', () => {
    const keys = Object.keys(App.triggers).filter((k) => App.triggers[k].operation.type === 'hook');
    expect(keys).toHaveLength(Object.keys(EVENTS).length);
    for (const event of Object.keys(EVENTS)) {
      const trigger = App.triggers[event.replace(/\./g, '_')];
      expect(trigger.operation.type).toBe('hook');
      expect(trigger.operation.sample.eventType).toBe(event);
    }
  });

  describe('naming conventions', () => {
    const steps = (group) => Object.values(App[group]);
    const hooks = steps('triggers').filter((t) => t.operation.type === 'hook');
    const fields = ['triggers', 'creates', 'searches'].flatMap((group) =>
      steps(group).flatMap((step) => (step.operation.inputFields || []).map((field) => ({ step: step.key, ...field }))),
    );

    it('labels every instant trigger "New ..." or "Updated ..."', () => {
      for (const t of hooks) expect(t.display.label).toMatch(/^(New|Updated) [A-Z]/);
      expect(App.triggers.sale_detected.display.label).toBe('New Sale');
      expect(App.triggers.listing_created.display.label).toBe('New Listing');
      expect(App.triggers.inventory_quantity_changed.display.label).toBe('Updated Inventory Quantity');
    });

    it('describes every instant trigger in one sentence that starts "Triggers when"', () => {
      for (const t of hooks) {
        expect(t.display.description).toMatch(/^Triggers when [^.`]+\.$/);
      }
      expect(App.triggers.sale_detected.display.description).toBe('Triggers when a new sale is detected on any platform.');
    });

    it('starts action descriptions with a verb and search descriptions with "Finds"', () => {
      for (const c of steps('creates')) expect(c.display.description).toMatch(/^[A-Z][a-z]+s[ ,][^.]+\.$/);
      for (const s of steps('searches')) {
        expect(s.display.label).toMatch(/^Find /);
        expect(s.display.description).toMatch(/^Finds [^.]+\.$/);
      }
      expect(App.creates.create_inventory_item.display.description).toBe('Creates a new item in your inventory.');
    });

    it('never names the app in a label, description or help text', () => {
      const texts = [
        ...['triggers', 'creates', 'searches'].flatMap((group) =>
          steps(group).flatMap((step) => [step.display.label, step.display.description]),
        ),
        ...fields.flatMap((f) => [f.label, f.helpText]),
      ].filter(Boolean);
      expect(texts.length).toBeGreaterThan(60);
      for (const text of texts) expect(text).not.toMatch(/crossly/i);
    });

    it('writes help text as one sentence with no all-caps words other than ID and SKU', () => {
      for (const f of fields.filter((x) => x.helpText)) {
        expect(f.helpText).toMatch(/^[A-Z][^.]*\.$/);
        const shouted = (f.helpText.match(/\b[A-Z]{2,}\b/g) || []).filter((w) => !['ID', 'SKU'].includes(w));
        expect(shouted).toEqual([]);
      }
    });

    // Zapier treats an explicit type on a previously untyped field as a breaking change (C002) and refuses to
    // migrate live Zaps, so list fields stay untyped, which Zapier already reads as text.
    it('leaves every list input field untyped, as in 1.1.2', () => {
      const lists = fields.filter((f) => f.list);
      expect(lists.map((f) => `${f.step}.${f.key}`)).toEqual(
        expect.arrayContaining(['create_inventory_item.color', 'create_inventory_item.tags', 'create_inventory_item.images', 'set_stock.ids']),
      );
      for (const f of lists) expect(f.type).toBeUndefined();
    });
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

  it('falls back to the display name, then the user id, and never to the app name', async () => {
    const label = (inputData) => appTester(App.authentication.connectionLabel, { authData, inputData });
    expect(await label({ displayName: 'Sam Seller', userId: 'u1' })).toBe('Sam Seller');
    expect(await label({ email: null, displayName: null, userId: 'u1' })).toBe('u1');
    expect(await label({ data: { email: 'wrapped@example.com' } })).toBe('wrapped@example.com');
    expect(await label({})).toBe('');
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

  it('create_inventory_item never sends description or price', async () => {
    const fields = App.creates.create_inventory_item.operation.inputFields.map((f) => f.key);
    expect(fields).not.toContain('defaultDescription');
    expect(fields).not.toContain('defaultPrice');
    const scope = nock(API)
      .post('/api/v1/inventory', { defaultTitle: 'Levis 501', sku: 'LEV-501' })
      .reply(200, { id: 'inv-1', defaultTitle: 'Levis 501' });
    await appTester(App.creates.create_inventory_item.operation.perform, {
      authData,
      inputData: { defaultTitle: 'Levis 501', sku: 'LEV-501', defaultDescription: 'x', defaultPrice: '84' },
    });
    scope.done();
  });

  it('add_tracking requires a carrier and sends trackingNumber, carrier, labelCost', async () => {
    const fields = App.creates.add_tracking.operation.inputFields;
    expect(fields.find((f) => f.key === 'carrier').required).toBe(true);
    expect(fields.map((f) => f.key)).not.toContain('trackingUrl');
    const scope = nock(API)
      .post('/api/v1/orders/o-1/tracking', { trackingNumber: '9405', carrier: 'USPS', labelCost: 4.5 })
      .reply(200, { jobId: 'j1' });
    const result = await appTester(App.creates.add_tracking.operation.perform, {
      authData,
      inputData: { id: 'o-1', trackingNumber: '94 05', carrier: 'USPS', labelCost: '4.50', trackingUrl: 'https://x' },
    });
    expect(result).toEqual({ id: 'o-1', jobId: 'j1' });
    scope.done();
  });

  it('update_order offers the 8 settable statuses and sends tracking fields', async () => {
    const status = App.creates.update_order.operation.inputFields.find((f) => f.key === 'status');
    expect(status.choices).toEqual([
      'needs_fulfillment', 'label_purchased', 'shipped', 'in_transit', 'delivered', 'completed', 'disputed', 'refunded',
    ]);
    const scope = nock(API)
      .patch('/api/v1/orders/o-1', { status: 'shipped', trackingNumber: '1Z9', carrier: 'UPS', labelCost: 7 })
      .reply(200, { id: 'o-1', status: 'shipped' });
    await appTester(App.creates.update_order.operation.perform, {
      authData,
      inputData: { id: 'o-1', status: 'shipped', trackingNumber: '1Z9', carrier: 'UPS', labelCost: '7' },
    });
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
    const hex = 'ab'.repeat(32);
    expect(parseSignatureHeader(`t=1700000000,v1=${hex},v2=def`)).toEqual({ t: 1700000000, v1: [hex] });
    expect(parseSignatureHeader('t=1700000000,v1=abc')).toBeNull();
    expect(parseSignatureHeader('t=17x,v1=' + hex)).toBeNull();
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

  it('accepts any v1 during a secret rotation', () => {
    const now = 1700000000;
    const current = sign('{"a":1}', now).split(',v1=')[1];
    const previous = sign('{"a":1}', now, 'old_secret').split(',v1=')[1];
    expect(verifySignature('{"a":1}', `t=${now},v1=${previous},v1=${current}`, SECRET, now)).toBe(true);
    expect(verifySignature('{"a":1}', `t=${now},v1=${current},v1=${previous}`, SECRET, now)).toBe(true);
    expect(verifySignature('{"a":1}', `t=${now},v1=${previous}`, SECRET, now)).toBe(false);
  });
});
