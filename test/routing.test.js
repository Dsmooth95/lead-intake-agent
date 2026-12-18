import test from 'node:test';
import assert from 'node:assert/strict';
import { decideAction } from '../src/routing.js';

const d = (score, category) => decideAction({ score, category });

test('sales: boundary scores 1-5', () => {
  assert.deepEqual(d(1, 'sales'), { action: 'discard', dealCreate: false, tag: null });
  assert.deepEqual(d(2, 'sales'), { action: 'nurture', dealCreate: false, tag: 'nurture' });
  assert.deepEqual(d(3, 'sales'), { action: 'nurture', dealCreate: false, tag: 'nurture' });
  assert.deepEqual(d(4, 'sales'), { action: 'hot', dealCreate: true, tag: 'hot' });
  assert.deepEqual(d(5, 'sales'), { action: 'hot', dealCreate: true, tag: 'hot' });
});

test('spam is always discarded, even with a high score', () => {
  for (const s of [1, 2, 3, 4, 5]) assert.equal(d(s, 'spam').action, 'discard');
});

test('support and partner: contact only, tagged by category', () => {
  for (const s of [2, 3, 4, 5]) {
    assert.deepEqual(d(s, 'support'), { action: 'support', dealCreate: false, tag: 'support' });
    assert.deepEqual(d(s, 'partner'), { action: 'partner', dealCreate: false, tag: 'partner' });
  }
});

test('score 1 discards any category', () => {
  assert.equal(d(1, 'support').action, 'discard');
  assert.equal(d(1, 'partner').action, 'discard');
});
