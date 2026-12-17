import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encryptJson, decryptJson } from '../src/crypto.js';

test('round trip returns deep-equal object', async () => {
  const obj = { a: [1, 2], b: 'ü' };
  const bundle = await encryptJson(obj, 'pw-123456789012');
  assert.deepEqual(await decryptJson(bundle, 'pw-123456789012'), obj);
});

test('wrong password rejects with "wrong password"', async () => {
  const bundle = await encryptJson({ x: 1 }, 'right-password-1');
  await assert.rejects(decryptJson(bundle, 'wrong-password-1'), { message: 'wrong password' });
});

test('two encryptions differ in salt, iv and data', async () => {
  const a = await encryptJson({ x: 1 }, 'pw-123456789012');
  const b = await encryptJson({ x: 1 }, 'pw-123456789012');
  assert.notEqual(a.salt, b.salt);
  assert.notEqual(a.iv, b.iv);
  assert.notEqual(a.data, b.data);
});

test('tampered data rejects with "wrong password"', async () => {
  const bundle = await encryptJson({ x: 1 }, 'pw-123456789012');
  const bytes = Uint8Array.from(Buffer.from(bundle.data, 'base64'));
  bytes[0] ^= 1;
  const bad = { ...bundle, data: Buffer.from(bytes).toString('base64') };
  await assert.rejects(decryptJson(bad, 'pw-123456789012'), { message: 'wrong password' });
});

test('multi-MB payload round trips', async () => {
  const obj = { big: 'x'.repeat(6 * 1024 * 1024) };
  const bundle = await encryptJson(obj, 'pw-123456789012');
  assert.equal((await decryptJson(bundle, 'pw-123456789012')).big.length, obj.big.length);
});
