import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  hashPasscode,
  timingSafeStringEqual,
  verifyPasscodeHash,
} from './admin/adminTokenHelpers.ts';

describe('adminTokenHelpers', () => {
  it('compares strings securely with timingSafeStringEqual', () => {
    assert.equal(timingSafeStringEqual('secret-token', 'secret-token'), true);
    assert.equal(timingSafeStringEqual('secret-token', 'secret-tokeN'), false);
    assert.equal(timingSafeStringEqual('short', 'much-longer-string'), false);
    assert.equal(timingSafeStringEqual('', ''), true);
  });

  it('hashes and verifies passcodes with scrypt', async () => {
    const encoded = await hashPasscode('EquityPeerPace!2026');
    assert.ok(encoded.startsWith('scrypt$'));
    assert.equal(encoded.split('$').length, 3);
    assert.equal(await verifyPasscodeHash('EquityPeerPace!2026', encoded), true);
    assert.equal(await verifyPasscodeHash('wrong-passcode', encoded), false);
  });

  it('rejects malformed passcode encodings safely', async () => {
    assert.equal(await verifyPasscodeHash('pw', ''), false);
    assert.equal(await verifyPasscodeHash('pw', 'bcrypt$aa$bb'), false);
    assert.equal(await verifyPasscodeHash('pw', 'scrypt$$'), false);
    assert.equal(await verifyPasscodeHash('pw', 'scrypt$0102$abcd'), false);
  });
});
