import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { upsertContact, createDeal } from '../src/hubspot.js';

const TOKEN = 'pat-test-SECRET-TOKEN-123';
const realFetch = globalThis.fetch;
let calls;

const json = (status, body) => new Response(JSON.stringify(body), { status });
const mock = (...responses) => {
  calls = [];
  globalThis.fetch = async (url, opts) => {
    calls.push({ url, method: opts.method, body: opts.body ? JSON.parse(opts.body) : undefined, headers: opts.headers });
    return responses.shift();
  };
};

beforeEach(() => {
  process.env.HUBSPOT_TOKEN = TOKEN;
  process.env.HUBSPOT_RETRY_DELAY_MS = '0';
  process.env.HUBSPOT_DEAL_STAGE = 'appointmentscheduled';
});
afterEach(() => { globalThis.fetch = realFetch; });

const lead = { name: 'Ann Marie Lee', email: 'ann@x.com', company: 'X Co', message: 'hi', source: '' };
const analysis = { summary: 'sum', score: 4, category: 'sales', next_step: 'n' };

test('updates when the contact exists', async () => {
  mock(json(200, { results: [{ id: '42' }] }), json(200, { id: '42' }));
  const id = await upsertContact(lead, analysis);
  assert.equal(id, '42');
  assert.equal(calls[0].url, 'https://api.hubapi.com/crm/v3/objects/contacts/search');
  assert.equal(calls[1].method, 'PATCH');
  assert.equal(calls[1].url, 'https://api.hubapi.com/crm/v3/objects/contacts/42');
  assert.equal(calls[1].headers.Authorization, `Bearer ${TOKEN}`);
  assert.deepEqual(calls[1].body.properties, {
    firstname: 'Ann', lastname: 'Marie Lee', email: 'ann@x.com', company: 'X Co',
    ai_summary: 'sum', ai_score: '4', ai_category: 'sales',
  });
});

test('creates when the contact does not exist', async () => {
  mock(json(200, { results: [] }), json(201, { id: '99' }));
  const id = await upsertContact(lead, analysis);
  assert.equal(id, '99');
  assert.equal(calls[1].method, 'POST');
  assert.equal(calls[1].url, 'https://api.hubapi.com/crm/v3/objects/contacts');
});

test('creates a deal associated to the contact', async () => {
  mock(json(201, { id: 'D1' }));
  const id = await createDeal(lead, '42');
  assert.equal(id, 'D1');
  assert.equal(calls[0].url, 'https://api.hubapi.com/crm/v3/objects/deals');
  assert.equal(calls[0].body.properties.dealname, 'X Co - inbound lead');
  assert.equal(calls[0].body.properties.dealstage, 'appointmentscheduled');
  assert.deepEqual(calls[0].body.associations[0], {
    to: { id: '42' },
    types: [{ associationCategory: 'HUBSPOT_DEFINED', associationTypeId: 3 }],
  });
});

test('retries once on a 429 then succeeds', async () => {
  mock(json(429, { message: 'rate limited' }), json(200, { results: [{ id: '7' }] }), json(200, {}));
  const id = await upsertContact(lead, analysis);
  assert.equal(id, '7');
  assert.equal(calls.length, 3); // search (429), search (ok), patch
});

test('error text contains status and message but no token', async () => {
  mock(json(403, { message: 'missing scopes' }));
  await assert.rejects(upsertContact(lead, analysis), (err) => {
    assert.match(err.message, /403/);
    assert.match(err.message, /missing scopes/);
    assert.ok(!err.message.includes(TOKEN));
    return true;
  });
});

test('gives up after 2 retries on persistent 5xx', async () => {
  mock(json(503, { message: 'down' }), json(503, { message: 'down' }), json(503, { message: 'down' }));
  await assert.rejects(upsertContact(lead, analysis), /503/);
  assert.equal(calls.length, 3);
});
