import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_FIREBASE_PUBLIC_CONFIG,
  resolveFirebaseClientConfig,
} from './firebaseConfig.ts';

test('resolveFirebaseClientConfig returns unconfigured when both env and file are absent', () => {
  const result = resolveFirebaseClientConfig({}, null, DEFAULT_FIREBASE_PUBLIC_CONFIG);
  assert.equal(result.isConfigured, false);
  assert.equal(result.config, null);
});

test('resolveFirebaseClientConfig works with ONLY VITE_FIREBASE_API_KEY + non-secret defaults', () => {
  const result = resolveFirebaseClientConfig(
    { VITE_FIREBASE_API_KEY: 'test-runtime-web-key' },
    null,
    DEFAULT_FIREBASE_PUBLIC_CONFIG,
  );
  assert.equal(result.isConfigured, true);
  assert.equal(result.config?.apiKey, 'test-runtime-web-key');
  assert.equal(result.config?.projectId, DEFAULT_FIREBASE_PUBLIC_CONFIG.projectId);
  assert.equal(result.config?.firestoreDatabaseId, DEFAULT_FIREBASE_PUBLIC_CONFIG.firestoreDatabaseId);
});

test('resolveFirebaseClientConfig loads config from local file when env vars are unset', () => {
  const result = resolveFirebaseClientConfig({}, {
    projectId: 'demo-proj',
    appId: '1:123:web:abc',
    apiKey: 'demo-web-key',
    authDomain: 'demo-proj.firebaseapp.com',
    firestoreDatabaseId: 'custom-db',
  });

  assert.equal(result.isConfigured, true);
  assert.deepEqual(result.config, {
    projectId: 'demo-proj',
    appId: '1:123:web:abc',
    apiKey: 'demo-web-key',
    authDomain: 'demo-proj.firebaseapp.com',
    firestoreDatabaseId: 'custom-db',
  });
});

test('resolveFirebaseClientConfig lets VITE_FIREBASE_* env vars override or replace file config', () => {
  const result = resolveFirebaseClientConfig(
    {
      VITE_FIREBASE_PROJECT_ID: 'env-proj',
      VITE_FIREBASE_APP_ID: '1:999:web:xyz',
      VITE_FIREBASE_API_KEY: 'rotated-key',
      VITE_FIREBASE_DATABASE_ID: '(default)',
    },
    {
      projectId: 'old-proj',
      appId: '1:123:web:abc',
      apiKey: 'old-key',
      firestoreDatabaseId: 'old-db',
    },
  );

  assert.equal(result.isConfigured, true);
  assert.equal(result.config?.projectId, 'env-proj');
  assert.equal(result.config?.appId, '1:999:web:xyz');
  assert.equal(result.config?.apiKey, 'rotated-key');
  assert.equal(result.config?.firestoreDatabaseId, '(default)');
});

test('resolveFirebaseClientConfig requires projectId, appId, and apiKey before marking configured', () => {
  const incomplete = resolveFirebaseClientConfig(
    {
      VITE_FIREBASE_PROJECT_ID: 'env-proj',
      VITE_FIREBASE_API_KEY: '   ',
    },
    null,
  );
  assert.equal(incomplete.isConfigured, false);
  assert.equal(incomplete.config, null);
});
