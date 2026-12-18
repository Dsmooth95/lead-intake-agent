import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { parseAnalysis, analyzeLead } from '../src/claude.js';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

const clean = '{"summary":"Wants a demo","score":4,"category":"sales","next_step":"Call them"}';

test('parses clean JSON', () => {
  assert.deepEqual(parseAnalysis(clean), { summary: 'Wants a demo', score: 4, category: 'sales', next_step: 'Call them' });
});

test('parses code-fenced JSON', () => {
  const r = parseAnalysis('```json\n' + clean + '\n```');
  assert.equal(r.score, 4);
  assert.equal(r.category, 'sales');
});

test('falls back safely on garbage', () => {
  for (const bad of ['lol no', '', null, '{"score":3}', '{"summary":"x","score":3,"category":"weird"}']) {
    const r = parseAnalysis(bad);
    assert.equal(r.score, 1);
    assert.equal(r.category, 'spam');
    assert.ok(r.note);
  }
});

test('clamps score 9 to 5 and 0 to 1', () => {
  assert.equal(parseAnalysis('{"summary":"x","score":9,"category":"sales","next_step":"y"}').score, 5);
  assert.equal(parseAnalysis('{"summary":"x","score":0,"category":"sales","next_step":"y"}').score, 1);
});

test('analyzeLead calls the Messages API and parses the result', async () => {
  process.env.ANTHROPIC_API_KEY = 'test-key-not-real';
  let seen;
  globalThis.fetch = async (url, opts) => {
    seen = { url, opts };
    return new Response(JSON.stringify({ content: [{ type: 'text', text: clean }] }), { status: 200 });
  };
  const r = await analyzeLead({ name: 'A', email: 'a@b.co', company: '', message: 'hi', source: '' });
  assert.equal(seen.url, 'https://api.anthropic.com/v1/messages');
  assert.equal(seen.opts.headers['x-api-key'], 'test-key-not-real');
  assert.equal(r.score, 4);
});
