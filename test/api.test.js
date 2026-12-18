import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../api/index.js';

let server, url;
before(async () => {
  process.env.WEBHOOK_SECRET = 'test-secret-not-real';
  process.env.DRY_RUN = 'true';
  await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); });
  url = `http://127.0.0.1:${server.address().port}/api/leads`;
});
after(() => new Promise((r) => server.close(r)));

const post = (body, headers = {}) =>
  fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
const auth = { 'x-webhook-secret': 'test-secret-not-real' };
const lead = { name: 'Ann', email: 'ANN@x.com', company: 'X', message: 'Need pricing and a demo', source: 'web' };

test('401 without the secret', async () => {
  assert.equal((await post(lead)).status, 401);
  assert.equal((await post(lead, { 'x-webhook-secret': 'wrong' })).status, 401);
});

test('400 for invalid input', async () => {
  const res = await post({ name: '', email: 'bad' }, auth);
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.ok(body.errors.length > 0);
});

test('200 in DRY_RUN with the full response shape', async () => {
  const res = await post(lead, auth);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.action, 'hot');
  assert.equal(body.analysis.category, 'sales');
  assert.equal(body.contactId, null);
  assert.equal(body.dealId, null);
});
