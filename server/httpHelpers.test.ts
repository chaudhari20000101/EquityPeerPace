import assert from 'node:assert/strict';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import type { Request, Response } from 'express';
import {
  isRateLimitedMessage,
  parseRangeParam,
  sendJsonCompressed,
} from './httpHelpers.ts';

function createMockRes() {
  const headers = new Map<string, string>();
  let body: unknown = null;
  const res = {
    setHeader(key: string, value: string) {
      headers.set(key.toLowerCase(), value);
      return res;
    },
    send(payload: unknown) {
      body = payload;
      return res;
    },
  } as unknown as Response;
  return {
    res,
    headers,
    getBody: () => body,
  };
}

test('parseRangeParam accepts valid ranges and defaults to 5y', () => {
  assert.equal(parseRangeParam('1y'), '1y');
  assert.equal(parseRangeParam('3y'), '3y');
  assert.equal(parseRangeParam('5y'), '5y');
  assert.equal(parseRangeParam('10y'), '10y');
  assert.equal(parseRangeParam('20y'), '5y');
  assert.equal(parseRangeParam(undefined), '5y');
  assert.equal(parseRangeParam(123), '5y');
});

test('isRateLimitedMessage detects 429 and rate-limit text', () => {
  assert.equal(isRateLimitedMessage('HTTP 429 Too Many Requests'), true);
  assert.equal(isRateLimitedMessage('Upstream rate-limit reached'), true);
  assert.equal(isRateLimitedMessage('Rate limit exceeded'), true);
  assert.equal(isRateLimitedMessage('Internal server error 500'), false);
  assert.equal(isRateLimitedMessage('Order #42900 failed'), false);
});

test('sendJsonCompressed sends plain JSON for small payloads', async () => {
  const req = { headers: { 'accept-encoding': 'gzip' } } as Request;
  const { res, headers, getBody } = createMockRes();
  await sendJsonCompressed(req, res, { ok: true, count: 2 });
  assert.equal(headers.get('content-type'), 'application/json; charset=utf-8');
  assert.equal(headers.get('content-encoding'), undefined);
  assert.deepEqual(JSON.parse(String(getBody())), { ok: true, count: 2 });
});

test('sendJsonCompressed gzips large payloads when client accepts gzip', async () => {
  const req = { headers: { 'accept-encoding': 'gzip, deflate, br' } } as Request;
  const { res, headers, getBody } = createMockRes();
  const payload = { items: Array.from({ length: 400 }, (_, i) => ({ id: i, text: 'x'.repeat(50) })) };
  await sendJsonCompressed(req, res, payload);
  assert.equal(headers.get('content-encoding'), 'gzip');
  assert.equal(headers.get('vary'), 'Accept-Encoding');
  const buf = getBody();
  assert.ok(Buffer.isBuffer(buf));
  const decoded = JSON.parse(gunzipSync(buf).toString('utf8'));
  assert.equal(decoded.items.length, 400);
});

test('sendJsonCompressed skips gzip when client does not accept gzip', async () => {
  const req = { headers: { 'accept-encoding': 'identity' } } as Request;
  const { res, headers, getBody } = createMockRes();
  const payload = { text: 'a'.repeat(20_000) };
  await sendJsonCompressed(req, res, payload);
  assert.equal(headers.get('content-encoding'), undefined);
  const decoded = JSON.parse(String(getBody()));
  assert.equal(decoded.text.length, 20_000);
});
