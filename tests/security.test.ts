import assert from 'node:assert/strict';
import test from 'node:test';
import {
  checkRateLimit,
  cleanEnvVal,
  escapeHtml,
  isPrivateIpAddress,
  pruneCache,
  type CacheEntry,
} from '../server/security.js';

test('pruneCache removes expired entries first and respects maxEntries', () => {
  const cache = new Map<string, CacheEntry>([
    ['expired-1', { expiresAt: 100, data: 1 }],
    ['live-1', { expiresAt: 5000, data: 2 }],
    ['live-2', { expiresAt: 5000, data: 3 }],
    ['live-3', { expiresAt: 5000, data: 4 }],
  ]);

  pruneCache(cache, 2, 1000);

  assert.equal(cache.size, 2);
  assert.equal(cache.has('expired-1'), false);
  assert.equal(cache.has('live-1'), false);
  assert.equal(cache.has('live-2'), true);
  assert.equal(cache.has('live-3'), true);
});

test('pruneCache leaves cache untouched when within limit', () => {
  const cache = new Map<string, CacheEntry>([
    ['a', { expiresAt: 100, data: 1 }],
  ]);
  pruneCache(cache, 5, 1000);
  assert.equal(cache.size, 1);
});

test('checkRateLimit allows requests up to limit and resets after window', () => {
  const buckets = new Map<string, number[]>();
  assert.equal(checkRateLimit(buckets, 'u1', 2, 1000, 100), true);
  assert.equal(checkRateLimit(buckets, 'u1', 2, 1000, 200), true);
  assert.equal(checkRateLimit(buckets, 'u1', 2, 1000, 300), false);
  assert.equal(checkRateLimit(buckets, 'u2', 2, 1000, 300), true);
  assert.equal(checkRateLimit(buckets, 'u1', 2, 1000, 1200), true);
});

test('checkRateLimit prunes stale buckets when map grows past 1000 entries', () => {
  const buckets = new Map<string, number[]>();
  for (let i = 0; i < 1005; i++) {
    buckets.set(`stale-${i}`, [0]);
  }
  assert.equal(checkRateLimit(buckets, 'fresh', 2, 1000, 5000), true);
  assert.equal(buckets.size, 1);
  assert.equal(buckets.has('fresh'), true);
});

test('isPrivateIpAddress classifies private, loopback, link-local, and public IPs', () => {
  assert.equal(isPrivateIpAddress('127.0.0.1'), true);
  assert.equal(isPrivateIpAddress('10.0.0.5'), true);
  assert.equal(isPrivateIpAddress('172.16.0.1'), true);
  assert.equal(isPrivateIpAddress('172.31.255.254'), true);
  assert.equal(isPrivateIpAddress('192.168.1.10'), true);
  assert.equal(isPrivateIpAddress('169.254.169.254'), true);
  assert.equal(isPrivateIpAddress('100.64.0.1'), true);
  assert.equal(isPrivateIpAddress('::1'), true);
  assert.equal(isPrivateIpAddress('fe80::1'), true);
  assert.equal(isPrivateIpAddress('fc00::1'), true);
  assert.equal(isPrivateIpAddress('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateIpAddress('not-an-ip'), true);

  assert.equal(isPrivateIpAddress('8.8.8.8'), false);
  assert.equal(isPrivateIpAddress('1.1.1.1'), false);
  assert.equal(isPrivateIpAddress('172.32.0.1'), false);
  assert.equal(isPrivateIpAddress('2001:4860:4860::8888'), false);
});

test('escapeHtml neutralizes special HTML characters', () => {
  assert.equal(
    escapeHtml(`<script>alert("x" & 'y')</script>`),
    '&lt;script&gt;alert(&quot;x&quot; &amp; &#39;y&#39;)&lt;/script&gt;'
  );
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(undefined), '');
  assert.equal(escapeHtml(42), '42');
});

test('cleanEnvVal strips zero-width characters, spaces, and surrounding quotes', () => {
  assert.equal(cleanEnvVal('  "\u200Babc123\uFEFF"  '), 'abc123');
  assert.equal(cleanEnvVal("'token-val'"), 'token-val');
  assert.equal(cleanEnvVal(undefined), '');
  assert.equal(cleanEnvVal('   '), '');
});
