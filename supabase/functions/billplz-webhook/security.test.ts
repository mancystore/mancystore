import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';

import {
  constantTimeEqual,
  createSignature,
  parseSignedCallbackParams,
  readLimitedBody,
} from './security.ts';

test('Billplz signatures sort fields and match an independent HMAC-SHA256 result', async () => {
  const fields: Array<[string, string]> = [
    ['state', 'paid'],
    ['collection_id', 'collection-test'],
    ['amount', '12500'],
    ['id', 'bill-test'],
    ['paid', 'true'],
  ];
  const secret = 'local-test-key-only';
  const source = [
    'amount12500',
    'collection_idcollection-test',
    'idbill-test',
    'paidtrue',
    'statepaid',
  ].join('|');
  const expected = createHmac('sha256', secret).update(source).digest('hex');

  assert.equal(await createSignature(fields, secret), expected);
  assert.equal(
    await createSignature([...fields].reverse(), secret),
    expected,
  );
  assert.notEqual(
    await createSignature(fields.map(([key, value]) => [key, key === 'amount' ? '1' : value]), secret),
    expected,
  );
});

test('signature comparison accepts only matching 64-character hexadecimal digests', () => {
  const signature = 'a'.repeat(64);
  assert.equal(constantTimeEqual(signature, signature.toUpperCase()), true);
  assert.equal(constantTimeEqual(signature, 'b'.repeat(64)), false);
  assert.equal(constantTimeEqual('short', signature), false);
  assert.equal(constantTimeEqual('g'.repeat(64), signature), false);
});

test('callback parser rejects duplicate parameter names, including case aliases', () => {
  assert.equal(
    parseSignedCallbackParams(new URLSearchParams('id=one&ID=two&x_signature=abc')),
    null,
  );
  assert.equal(
    parseSignedCallbackParams(new URLSearchParams('x_signature=one&X_SIGNATURE=two')),
    null,
  );
});

test('callback request body is capped while streaming', async () => {
  const accepted = new Request('https://local.test/callback', {
    method: 'POST',
    body: 'id=bill-test',
  });
  assert.equal(await readLimitedBody(accepted.body, 32), 'id=bill-test');

  const oversized = new Request('https://local.test/callback', {
    method: 'POST',
    body: 'x'.repeat(40),
  });
  await assert.rejects(
    readLimitedBody(oversized.body, 32),
    { name: 'RangeError' },
  );
});
