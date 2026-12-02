import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAuthorizedHeaders } from './auth0Helpers';

test('buildAuthorizedHeaders preserves Authorization Bearer and Content-Type without letting empty values overwrite auth', () => {
  const headers = buildAuthorizedHeaders(
    {
      Authorization: 'Bearer test-sso-access-token-123456',
      'x-vz-actor-email': 'owner@vz.gay',
    },
    {
      'Content-Type': 'application/json',
      Authorization: '',
    }
  );

  assert.equal(headers.Authorization, 'Bearer test-sso-access-token-123456');
  assert.equal(headers['Content-Type'], 'application/json');
  assert.equal(headers['x-vz-actor-email'], 'owner@vz.gay');
});

test('buildAuthorizedHeaders works for header-only requests like DELETE without Content-Type', () => {
  const headers = buildAuthorizedHeaders({
    Authorization: 'Bearer token-delete-xyz-7890',
  });

  assert.deepEqual(headers, {
    Authorization: 'Bearer token-delete-xyz-7890',
  });
});

test('buildAuthorizedHeaders omits blank headers safely', () => {
  const headers = buildAuthorizedHeaders(
    { Authorization: '   ' },
    { 'Content-Type': 'application/json' }
  );

  assert.deepEqual(headers, {
    'Content-Type': 'application/json',
  });
});
