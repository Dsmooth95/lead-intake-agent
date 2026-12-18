import test from 'node:test';
import assert from 'node:assert/strict';
import { validateLead } from '../src/validate.js';

const good = { name: 'Ann Lee', email: 'ann@x.com', company: 'X', message: 'hello', source: 'web' };

test('valid lead passes', () => {
  const r = validateLead(good);
  assert.equal(r.valid, true);
  assert.deepEqual(r.lead, good);
});

test('bad email is rejected', () => {
  const r = validateLead({ ...good, email: 'not-an-email' });
  assert.equal(r.valid, false);
  assert.ok(r.errors.some((e) => e.includes('email')));
});

test('missing fields are reported', () => {
  const r = validateLead({});
  assert.equal(r.valid, false);
  assert.ok(r.errors.length >= 3);
  assert.equal(validateLead(null).valid, false);
});

test('oversized message is capped at 2000 chars', () => {
  const r = validateLead({ ...good, message: 'a'.repeat(5000) });
  assert.equal(r.valid, true);
  assert.equal(r.lead.message.length, 2000);
});

test('trims strings and lowercases email', () => {
  const r = validateLead({ name: '  Ann ', email: '  ANN@X.COM ', company: ' X ', message: ' hi ', source: ' web ' });
  assert.deepEqual(r.lead, { name: 'Ann', email: 'ann@x.com', company: 'X', message: 'hi', source: 'web' });
});
