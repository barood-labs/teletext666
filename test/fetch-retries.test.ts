import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cachedFetch, getFetchPolicy, resetCache, resetFetchPolicy, setFetchPolicy } from '../src/feeds/fetch.ts';

const json = (status: number, body: unknown = { ok: true }) => ({
  ok: status >= 200 && status < 300, status,
  json: async () => body,
  text: async () => JSON.stringify(body),
} as unknown as Response);

test('retries: fail, fail, succeed => success after 3 calls (follow-up R17)', async () => {
  resetCache();
  let calls = 0;
  const orig = globalThis.fetch;
  globalThis.fetch = (() => {
    calls++;
    return calls < 3 ? Promise.resolve(json(429)) : Promise.resolve(json(200, { fine: 1 }));
  }) as typeof fetch;
  try {
    const d = await cachedFetch('https://example.test/x', { retries: 2, backoff: [1, 1] });
    assert.deepEqual(d, { fine: 1 });
    assert.equal(calls, 3, 'exactly 1 + retries calls');
  } finally {
    globalThis.fetch = orig;
    resetCache();
  }
});

test('retries: always fail => throws after 1+retries calls (follow-up R17)', async () => {
  resetCache();
  let calls = 0;
  const orig = globalThis.fetch;
  globalThis.fetch = (() => { calls++; return Promise.resolve(json(500)); }) as typeof fetch;
  try {
    await assert.rejects(() => cachedFetch('https://example.test/y', { retries: 2, backoff: [1, 1] }), /HTTP 500/);
    assert.equal(calls, 3, 'exactly 1 + retries calls');
  } finally {
    globalThis.fetch = orig;
    resetCache();
  }
});

test('retries: default 0 => single call, throws on failure (follow-up R17)', async () => {
  resetCache();
  let calls = 0;
  const orig = globalThis.fetch;
  globalThis.fetch = (() => { calls++; return Promise.resolve(json(503)); }) as typeof fetch;
  try {
    await assert.rejects(() => cachedFetch('https://example.test/z'), /HTTP 503/);
    assert.equal(calls, 1, 'no retries by default (live server unchanged)');
  } finally {
    globalThis.fetch = orig;
    resetCache();
  }
});

test('retries: network error also retried; error name reported (follow-up R17)', async () => {
  resetCache();
  let calls = 0;
  const orig = globalThis.fetch;
  globalThis.fetch = (() => { calls++; return Promise.reject(new TypeError('fetch failed')); }) as typeof fetch;
  try {
    await assert.rejects(() => cachedFetch('https://example.test/n', { retries: 1, backoff: [1] }), /fetch failed|TypeError/);
    assert.equal(calls, 2);
  } finally {
    globalThis.fetch = orig;
    resetCache();
  }
});

test('fetch policy: setFetchPolicy applies timeout/retries process-wide; reset restores defaults (follow-up R17)', async () => {
  setFetchPolicy({ timeout: 10000, retries: 2, backoff: [1, 1] });
  assert.deepEqual(getFetchPolicy(), { timeout: 10000, retries: 2, backoff: [1, 1] });
  let calls = 0;
  const orig = globalThis.fetch;
  globalThis.fetch = (() => { calls++; return Promise.resolve(calls < 3 ? json(429) : json(200)); }) as typeof fetch;
  try {
    const d = await cachedFetch('https://example.test/p');
    assert.deepEqual(d, { ok: true });
    assert.equal(calls, 3, 'policy retries applied without per-call opts');
  } finally {
    globalThis.fetch = orig;
    resetCache();
    resetFetchPolicy();
  }
  assert.deepEqual(getFetchPolicy(), { timeout: 4000, retries: 0, backoff: [500, 1500, 4500] });
});
