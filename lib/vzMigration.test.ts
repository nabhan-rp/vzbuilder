import assert from 'node:assert/strict';
import test from 'node:test';
import { NextRequest } from 'next/server';
import {
  buildVzAuthorizeUrl,
  buildVzLogoutUrl,
  DEFAULT_VZ_ACCOUNT_PORTAL_URL,
  DEFAULT_VZ_ACCOUNTS_DOMAIN,
  DEFAULT_VZ_OIDC_CLIENT_ID,
  derivePkceCodeChallengeS256,
  generatePkceRandomToken,
  mapAuth0UserProfile,
  resolveAuth0Config,
  resolveVzAccountPortalUrl,
  resolveVzOidcRedirectUri,
} from './auth0Helpers';
import type { D1DatabaseLike, MultiD1Bindings } from './d1Router';
import {
  buildDualIdentityCandidates,
  canIdentityEditSite,
  canIdentityViewSite,
  matchesDualIdentityOwnership,
  matchesMediaOwnershipOrShare,
} from './identityOwnership';
import {
  assertStrictlyReadOnlySelectSql,
  computeUserServiceSummaryFromStore,
  normalizeInternalSummaryServiceId,
  queryUserServiceSummaryFromD1,
} from './internalUserSummary';
import { createInitialWorkspaceStore } from './seedData';
import {
  constantTimeSecretEqual,
  extractDualIdentityFromClaims,
  resetVzJwksCacheForTests,
  verifyVzOidcJwt,
} from './vzOidcServer';
import { GET as getInternalUserSummary } from '../app/internal/v1/user-summary/route';

function base64UrlEncodeBytes(bytes: Uint8Array): string {
  return Buffer.from(bytes)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlEncodeJson(value: unknown): string {
  return base64UrlEncodeBytes(new TextEncoder().encode(JSON.stringify(value)));
}

async function signJwtWithWebCrypto(options: {
  alg: 'ES256' | 'RS256';
  kid: string;
  privateKey: CryptoKey;
  payload: Record<string, unknown>;
}): Promise<string> {
  const headerB64 = base64UrlEncodeJson({
    alg: options.alg,
    typ: 'JWT',
    kid: options.kid,
  });
  const payloadB64 = base64UrlEncodeJson(options.payload);
  const signingInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);

  const algorithm: EcdsaParams | AlgorithmIdentifier =
    options.alg === 'ES256'
      ? { name: 'ECDSA', hash: 'SHA-256' }
      : { name: 'RSASSA-PKCS1-v1_5' };

  const signature = await crypto.subtle.sign(algorithm, options.privateKey, signingInput);
  return `${headerB64}.${payloadB64}.${base64UrlEncodeBytes(new Uint8Array(signature))}`;
}

test('OIDC PKCE S256 helpers generate valid authorize & logout URLs across all 3 portal domains', async () => {
  const config = resolveAuth0Config({});
  assert.equal(config.domain, DEFAULT_VZ_ACCOUNTS_DOMAIN);
  assert.equal(config.clientId, DEFAULT_VZ_OIDC_CLIENT_ID);
  assert.equal(resolveVzAccountPortalUrl(), DEFAULT_VZ_ACCOUNT_PORTAL_URL);
  assert.equal(DEFAULT_VZ_ACCOUNT_PORTAL_URL, 'https://myaccount.vz.gay');

  const verifier = generatePkceRandomToken(32);
  assert.ok(verifier.length >= 43);
  const challenge = await derivePkceCodeChallengeS256(verifier);
  assert.equal(challenge.length, 43);
  assert.ok(/^[A-Za-z0-9_-]+$/.test(challenge));

  const origins = [
    'https://builder.vz.gay',
    'https://business.vz.gay',
    'https://go-blog.vz.gay',
  ];

  for (const origin of origins) {
    const redirectUri = resolveVzOidcRedirectUri(origin);
    assert.equal(redirectUri, `${origin}/auth/callback`);

    const authUrl = new URL(
      buildVzAuthorizeUrl({
        domain: config.domain,
        clientId: config.clientId,
        redirectUri,
        state: 'state_abc',
        nonce: 'nonce_xyz',
        codeChallenge: challenge,
        screenHint: 'signup',
      })
    );
    assert.equal(authUrl.origin, 'https://accounts.vz.gay');
    assert.equal(authUrl.pathname, '/oauth/authorize');
    assert.equal(authUrl.searchParams.get('response_type'), 'code');
    assert.equal(authUrl.searchParams.get('client_id'), 'vzbuilder');
    assert.equal(authUrl.searchParams.get('redirect_uri'), redirectUri);
    assert.equal(authUrl.searchParams.get('code_challenge_method'), 'S256');
    assert.equal(authUrl.searchParams.get('code_challenge'), challenge);
    assert.equal(authUrl.searchParams.get('screen_hint'), 'signup');

    const logoutUrl = new URL(
      buildVzLogoutUrl({
        domain: config.domain,
        clientId: config.clientId,
        postLogoutRedirectUri: origin,
      })
    );
    assert.equal(logoutUrl.origin, 'https://accounts.vz.gay');
    assert.equal(logoutUrl.pathname, '/oauth/logout');
    assert.equal(logoutUrl.searchParams.get('post_logout_redirect_uri'), origin);
  }
});

test('ES256 & RS256 JWKS verification succeeds via VZACCOUNTS Service Binding and rejects invalid tokens', async () => {
  resetVzJwksCacheForTests();
  const ecPair = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify']
  );
  const ecPublicJwk = await crypto.subtle.exportKey('jwk', ecPair.publicKey);

  const rsaPair = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify']
  );
  const rsaPublicJwk = await crypto.subtle.exportKey('jwk', rsaPair.publicKey);

  let jwksFetchCount = 0;
  const mockVzAccounts = {
    async fetch(input: Request | string): Promise<Response> {
      const url = typeof input === 'string' ? input : input.url;
      if (url.endsWith('/.well-known/jwks.json')) {
        jwksFetchCount += 1;
        const keys =
          jwksFetchCount === 1
            ? [{ ...ecPublicJwk, kid: 'vz-es256-v1', use: 'sig', alg: 'ES256' }]
            : [
                { ...ecPublicJwk, kid: 'vz-es256-v1', use: 'sig', alg: 'ES256' },
                { ...rsaPublicJwk, kid: 'vz-rs256-v2', use: 'sig', alg: 'RS256' },
              ];
        return new Response(JSON.stringify({ keys }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response('not found', { status: 404 });
    },
  };

  const nowSec = Math.floor(Date.now() / 1000);
  const es256Jwt = await signJwtWithWebCrypto({
    alg: 'ES256',
    kid: 'vz-es256-v1',
    privateKey: ecPair.privateKey,
    payload: {
      iss: 'https://accounts.vz.gay',
      sub: 'vz_usr_998877',
      legacy_auth0_sub: 'auth0|legacy-user-42',
      aud: 'vzbuilder',
      email: 'creator@example.com',
      vz_mail: 'creator@imy.li',
      email_verified: true,
      name: 'Creator VZ',
      iat: nowSec - 10,
      exp: nowSec + 3600,
    },
  });

  const verified = await verifyVzOidcJwt(es256Jwt, {
    issuer: 'https://accounts.vz.gay',
    expectedAudience: 'vzbuilder',
    jwksFetcher: mockVzAccounts,
  });

  assert.equal(verified.ok, true);
  if (verified.ok) {
    assert.equal(verified.claims.sub, 'vz_usr_998877');
    const identity = extractDualIdentityFromClaims(verified.claims);
    assert.equal(identity.vzSub, 'vz_usr_998877');
    assert.equal(identity.legacyAuth0Sub, 'auth0|legacy-user-42');
    assert.equal(identity.primaryEmail, 'creator@example.com');
    assert.equal(identity.vzMail, 'creator@imy.li');
  }

  // Key rotation test: RS256 kid appears only on second JWKS fetch
  const rs256Jwt = await signJwtWithWebCrypto({
    alg: 'RS256',
    kid: 'vz-rs256-v2',
    privateKey: rsaPair.privateKey,
    payload: {
      iss: 'https://accounts.vz.gay',
      sub: 'vz_usr_rs256',
      aud: ['vzbuilder', 'https://accounts.vz.gay/oauth/userinfo'],
      email: 'rsa@example.com',
      iat: nowSec - 10,
      exp: nowSec + 3600,
    },
  });
  const rotatedVerify = await verifyVzOidcJwt(rs256Jwt, {
    issuer: 'https://accounts.vz.gay',
    expectedAudience: 'vzbuilder',
    jwksFetcher: mockVzAccounts,
  });
  assert.equal(rotatedVerify.ok, true);
  assert.equal(jwksFetchCount, 2);

  // Tampered signature must fail
  const tampered = `${es256Jwt.slice(0, -4)}AAAA`;
  const tamperedRes = await verifyVzOidcJwt(tampered, {
    issuer: 'https://accounts.vz.gay',
    expectedAudience: 'vzbuilder',
    jwksFetcher: mockVzAccounts,
  });
  assert.equal(tamperedRes.ok, false);

  // Expired token must fail
  const expiredJwt = await signJwtWithWebCrypto({
    alg: 'ES256',
    kid: 'vz-es256-v1',
    privateKey: ecPair.privateKey,
    payload: {
      iss: 'https://accounts.vz.gay',
      sub: 'vz_usr_998877',
      aud: 'vzbuilder',
      iat: nowSec - 7200,
      exp: nowSec - 120,
    },
  });
  const expiredRes = await verifyVzOidcJwt(expiredJwt, {
    issuer: 'https://accounts.vz.gay',
    expectedAudience: 'vzbuilder',
    jwksFetcher: mockVzAccounts,
  });
  assert.equal(expiredRes.ok, false);

  // Wrong issuer must fail
  const wrongIssJwt = await signJwtWithWebCrypto({
    alg: 'ES256',
    kid: 'vz-es256-v1',
    privateKey: ecPair.privateKey,
    payload: {
      iss: 'https://evil.example.com',
      sub: 'vz_usr_998877',
      aud: 'vzbuilder',
      iat: nowSec - 10,
      exp: nowSec + 3600,
    },
  });
  const wrongIssRes = await verifyVzOidcJwt(wrongIssJwt, {
    issuer: 'https://accounts.vz.gay',
    expectedAudience: 'vzbuilder',
    jwksFetcher: mockVzAccounts,
  });
  assert.equal(wrongIssRes.ok, false);
});

test('Dual-identity ownership preserves legacy Auth0 projects across vzSub, legacyAuth0Sub, primaryEmail, and vzMail', () => {
  const userIdentity = {
    vzSub: 'vz_u_1001',
    legacyAuth0Sub: 'auth0|old-sub-777',
    primaryEmail: 'owner.new@gmail.com',
    vzMail: 'owner@imy.li',
  };

  const candidates = buildDualIdentityCandidates(userIdentity);
  assert.deepEqual(candidates.emails, ['owner.new@gmail.com', 'owner@imy.li']);
  assert.deepEqual(candidates.subs, ['vz_u_1001', 'auth0|old-sub-777']);

  // Matches legacy Auth0 sub even if email changed
  assert.equal(
    matchesDualIdentityOwnership(
      { ownerSub: 'auth0|old-sub-777', ownerEmail: 'ancient@example.com' },
      userIdentity
    ),
    true
  );
  // Matches vzMail
  assert.equal(
    matchesDualIdentityOwnership({ ownerEmail: 'owner@imy.li' }, userIdentity),
    true
  );
  // Rejects unrelated owner
  assert.equal(
    matchesDualIdentityOwnership(
      { ownerSub: 'vz_u_other', ownerEmail: 'stranger@example.com' },
      userIdentity
    ),
    false
  );

  const defaultStore = createInitialWorkspaceStore();
  const legacySite = {
    ...defaultStore.sites[0],
    ownerSub: 'auth0|old-sub-777',
    ownerEmail: 'legacy-old@example.com',
  };
  assert.equal(canIdentityViewSite(legacySite, userIdentity), true);
  assert.equal(canIdentityEditSite(legacySite, userIdentity), true);
  assert.equal(
    canIdentityViewSite(legacySite, { primaryEmail: 'other@example.com', vzSub: 'vz_other' }),
    false
  );

  assert.deepEqual(
    matchesMediaOwnershipOrShare(
      { ownerEmail: 'owner@imy.li', sharedWith: [] },
      userIdentity
    ),
    { isOwner: true, isShared: false }
  );
  assert.deepEqual(
    matchesMediaOwnershipOrShare(
      {
        ownerEmail: 'colleague@example.com',
        sharedWith: [{ email: 'owner@imy.li', role: 'viewer', addedAt: '2026-01-01T00:00:00Z' }],
      },
      userIdentity
    ),
    { isOwner: false, isShared: true }
  );

  const mappedProfile = mapAuth0UserProfile({
    sub: 'vz_u_1001',
    legacy_auth0_sub: 'auth0|old-sub-777',
    email: 'owner.new@gmail.com',
    vz_mail: 'owner@imy.li',
    preferred_username: 'owner_vz',
    name: 'Owner VZ',
  });
  assert.equal(mappedProfile.provider, 'vz_accounts');
  assert.equal(mappedProfile.legacySub, 'auth0|old-sub-777');
  assert.equal(mappedProfile.vzMail, 'owner@imy.li');
  assert.equal(mappedProfile.username, 'owner_vz');
});

test('Strictly read-only SQL guard & constant-time secret helper enforce security invariants', () => {
  assert.equal(constantTimeSecretEqual('super-secret-rpc-123', 'super-secret-rpc-123'), true);
  assert.equal(constantTimeSecretEqual('super-secret-rpc-123', 'super-secret-rpc-124'), false);
  assert.equal(constantTimeSecretEqual('', ''), false);

  assert.doesNotThrow(() =>
    assertStrictlyReadOnlySelectSql('SELECT id, updated_at FROM sites WHERE owner_email = ?')
  );
  assert.throws(() =>
    assertStrictlyReadOnlySelectSql('DELETE FROM sites WHERE id = ?')
  );
  assert.throws(() =>
    assertStrictlyReadOnlySelectSql('SELECT id FROM sites WHERE id = ?; DROP TABLE sites')
  );
  assert.throws(() =>
    assertStrictlyReadOnlySelectSql('SELECT id FROM sites')
  );
  assert.throws(() =>
    assertStrictlyReadOnlySelectSql('CREATE TABLE IF NOT EXISTS x (id TEXT)')
  );

  assert.equal(normalizeInternalSummaryServiceId('go-blog'), 'go-blog');
  assert.equal(normalizeInternalSummaryServiceId('business'), 'business');
  assert.equal(normalizeInternalSummaryServiceId('builder'), 'builder');
  assert.equal(normalizeInternalSummaryServiceId(null), 'builder');
});

test('queryUserServiceSummaryFromD1 deduplicates dual-synced shards and computes exact metrics for builder, go-blog, and business', async () => {
  const executedSqls: string[] = [];

  function makeMockD1(dataset: {
    sites?: Array<Record<string, unknown>>;
    blog_posts?: Array<Record<string, unknown>>;
    marketplace_products?: Array<Record<string, unknown>>;
    media_assets?: Array<Record<string, unknown>>;
  }): D1DatabaseLike {
    return {
      prepare(query: string) {
        executedSqls.push(query);
        assertStrictlyReadOnlySelectSql(query);
        return {
          bind(...params: unknown[]) {
            const lowerParams = new Set(params.map((p) => String(p).toLowerCase()));
            return {
              async first<T>() {
                return null as T | null;
              },
              async all<T>() {
                const q = query.toLowerCase();
                if (q.includes('from blog_posts') && q.includes('inner join sites')) {
                  const ownedSiteIds = new Set(
                    (dataset.sites ?? [])
                      .filter(
                        (s) =>
                          !s.deleted_at &&
                          (lowerParams.has(String(s.owner_email ?? '').toLowerCase()) ||
                            lowerParams.has(String(s.owner_sub ?? '').toLowerCase()))
                      )
                      .map((s) => String(s.id))
                  );
                  const rows = (dataset.blog_posts ?? []).filter((p) =>
                    ownedSiteIds.has(String(p.site_id))
                  );
                  return { results: rows as T[] };
                }
                if (q.includes('from marketplace_products') && q.includes('inner join sites')) {
                  const ownedSiteIds = new Set(
                    (dataset.sites ?? [])
                      .filter(
                        (s) =>
                          !s.deleted_at &&
                          (lowerParams.has(String(s.owner_email ?? '').toLowerCase()) ||
                            lowerParams.has(String(s.owner_sub ?? '').toLowerCase()))
                      )
                      .map((s) => String(s.id))
                  );
                  const rows = (dataset.marketplace_products ?? []).filter((p) =>
                    ownedSiteIds.has(String(p.site_id))
                  );
                  return { results: rows as T[] };
                }
                if (q.includes('from sites')) {
                  const rows = (dataset.sites ?? []).filter((s) => {
                    if (s.deleted_at) return false;
                    if (q.includes('service = ?') && String(s.service) !== String(params[0])) {
                      return false;
                    }
                    return (
                      lowerParams.has(String(s.owner_email ?? '').toLowerCase()) ||
                      lowerParams.has(String(s.owner_sub ?? '').toLowerCase())
                    );
                  });
                  return { results: rows as T[] };
                }
                if (q.includes('from media_assets')) {
                  const rows = (dataset.media_assets ?? []).filter(
                    (m) =>
                      !m.deleted_at &&
                      lowerParams.has(String(m.owner_email ?? '').toLowerCase())
                  );
                  return { results: rows as T[] };
                }
                return { results: [] as T[] };
              },
              async run() {
                throw new Error('Write run() must never be called on read-only summary path!');
              },
            };
          },
        };
      },
    };
  }

  const sharedSiteRows = [
    {
      id: 'site_personal_1',
      service: 'builder',
      owner_sub: 'vz_u_55',
      owner_email: 'user@gmail.com',
      updated_at: '2026-04-01T10:00:00.000Z',
      deleted_at: null,
    },
    {
      id: 'site_blog_1',
      service: 'blog',
      owner_sub: 'auth0|legacy-55',
      owner_email: 'old@example.com',
      updated_at: '2026-04-05T12:00:00.000Z',
      deleted_at: null,
    },
    {
      id: 'site_biz_1',
      service: 'business',
      owner_sub: 'vz_u_55',
      owner_email: 'user@imy.li',
      updated_at: '2026-04-07T08:30:00.000Z',
      deleted_at: null,
    },
    {
      id: 'site_deleted_1',
      service: 'builder',
      owner_sub: 'vz_u_55',
      owner_email: 'user@gmail.com',
      updated_at: '2026-04-08T00:00:00.000Z',
      deleted_at: '2026-04-08T00:00:00.000Z',
    },
    {
      id: 'site_other_user',
      service: 'builder',
      owner_sub: 'vz_u_999',
      owner_email: 'other@example.com',
      updated_at: '2026-04-09T00:00:00.000Z',
      deleted_at: null,
    },
  ];

  const blogPosts = [
    { id: 'post_1', site_id: 'site_blog_1', published_at: '2026-04-06T09:00:00.000Z' },
    { id: 'post_2', site_id: 'site_blog_1', published_at: '2026-04-06T11:00:00.000Z' },
  ];

  const products = [
    { id: 'prod_1', site_id: 'site_biz_1', published_at: '2026-04-07T09:00:00.000Z' },
    { id: 'prod_2', site_id: 'site_biz_1', published_at: '2026-04-07T10:15:00.000Z' },
    { id: 'prod_3', site_id: 'site_biz_1', published_at: '2026-04-07T11:30:00.000Z' },
  ];

  const mediaAssets = [
    { id: 'med_1', owner_email: 'user@gmail.com', created_at: '2026-04-02T00:00:00.000Z', deleted_at: null },
    { id: 'med_2', owner_email: 'user@imy.li', created_at: '2026-04-08T14:00:00.000Z', deleted_at: null },
    { id: 'med_deleted', owner_email: 'user@gmail.com', created_at: '2026-04-09T00:00:00.000Z', deleted_at: '2026-04-09T01:00:00.000Z' },
  ];

  // Simulate dual-synced Master + Specialist shards to verify deduplication
  const multiD1: MultiD1Bindings = {
    master: makeMockD1({
      sites: sharedSiteRows,
      blog_posts: blogPosts,
      marketplace_products: products,
      media_assets: mediaAssets,
    }),
    studio: makeMockD1({ sites: sharedSiteRows.filter((s) => s.service === 'builder') }),
    blog: makeMockD1({
      sites: sharedSiteRows.filter((s) => s.service === 'blog'),
      blog_posts: blogPosts,
    }),
    business: makeMockD1({
      sites: sharedSiteRows.filter((s) => s.service === 'business'),
      marketplace_products: products,
    }),
    media: makeMockD1({ media_assets: mediaAssets }),
    moderation: null,
  };

  const identity = {
    vzSub: 'vz_u_55',
    legacyAuth0Sub: 'auth0|legacy-55',
    primaryEmail: 'user@gmail.com',
    vzMail: 'user@imy.li',
  };

  const builderSummary = await queryUserServiceSummaryFromD1(multiD1, 'builder', identity);
  assert.equal(builderSummary.ok, true);
  assert.equal(builderSummary.serviceId, 'builder');
  assert.equal(builderSummary.hasActivity, true);
  assert.equal(builderSummary.highlights[0].value, '3'); // deduplicated 3 active sites
  assert.equal(builderSummary.highlights[1].value, '2'); // deduplicated 2 active media assets
  assert.equal(builderSummary.lastActivityAt, '2026-04-08T14:00:00.000Z');

  const blogSummary = await queryUserServiceSummaryFromD1(multiD1, 'go-blog', identity);
  assert.equal(blogSummary.ok, true);
  assert.equal(blogSummary.serviceId, 'go-blog');
  assert.equal(blogSummary.highlights[0].value, '2');
  assert.equal(blogSummary.highlights[1].value, '1');
  assert.equal(blogSummary.lastActivityAt, '2026-04-06T11:00:00.000Z');

  const businessSummary = await queryUserServiceSummaryFromD1(multiD1, 'business', identity);
  assert.equal(businessSummary.ok, true);
  assert.equal(businessSummary.serviceId, 'business');
  assert.equal(businessSummary.highlights[0].value, '3');
  assert.equal(businessSummary.highlights[1].value, '1');
  assert.equal(businessSummary.lastActivityAt, '2026-04-07T11:30:00.000Z');

  assert.ok(executedSqls.length > 0);
  for (const sql of executedSqls) {
    assert.ok(/^SELECT\s+/i.test(sql.trim()));
  }
});

test('GET /internal/v1/user-summary rejects unauthorized requests with 401 and returns JSON summary with valid secret', async () => {
  const prevSecret = process.env.INTERNAL_RPC_SECRET;
  process.env.INTERNAL_RPC_SECRET = 'test-internal-rpc-secret-xyz';

  try {
    // Missing secret -> 401
    const unauthReq = new NextRequest(
      'https://builder.vz.gay/internal/v1/user-summary?serviceId=builder&domain=builder.vz.gay'
    );
    const unauthRes = await getInternalUserSummary(unauthReq);
    assert.equal(unauthRes.status, 401);

    // Wrong secret -> 401
    const wrongReq = new NextRequest(
      'https://builder.vz.gay/internal/v1/user-summary?serviceId=builder',
      {
        headers: {
          'X-VZ-Internal-Secret': 'wrong-secret',
          'X-VZ-User-Email': 'nabhan@vz.gay',
        },
      }
    );
    const wrongRes = await getInternalUserSummary(wrongReq);
    assert.equal(wrongRes.status, 401);

    // Valid secret + X-VZ-User-VzMail header compatibility (vzdashboard ecosystemAggregator format)
    const validReq = new NextRequest(
      'https://internal.vz.gay/internal/v1/user-summary?serviceId=go-blog&domain=go-blog.vz.gay',
      {
        headers: {
          'X-VZ-Internal-Secret': 'test-internal-rpc-secret-xyz',
          'X-VZ-User-Sub': 'vz_u_nabhan',
          'X-VZ-Legacy-Sub': 'auth0|nabhan',
          'X-VZ-User-Email': 'nabhan@vz.gay',
          'X-VZ-User-VzMail': 'nabhan@imy.li',
        },
      }
    );
    const validRes = await getInternalUserSummary(validReq);
    assert.equal(validRes.status, 200);
    const json = (await validRes.json()) as {
      ok: boolean;
      serviceId: string;
      hasActivity: boolean;
      summaryId: string;
      summaryEn: string;
      highlights: Array<{ labelId: string; labelEn: string; value: string }>;
      lastActivityAt: string | null;
    };
    assert.equal(json.ok, true);
    assert.equal(json.serviceId, 'go-blog');
    assert.equal(typeof json.hasActivity, 'boolean');
    assert.equal(typeof json.summaryId, 'string');
    assert.equal(typeof json.summaryEn, 'string');
    assert.equal(Array.isArray(json.highlights), true);
    assert.ok(json.highlights.length >= 2);

    // Fallback store summary helper sanity check
    const fallbackStore = createInitialWorkspaceStore();
    const fallbackSummary = computeUserServiceSummaryFromStore(fallbackStore, 'builder', {
      primaryEmail: 'nabhan@vz.gay',
    });
    assert.equal(fallbackSummary.ok, true);
    assert.equal(fallbackSummary.hasActivity, true);
  } finally {
    if (prevSecret === undefined) {
      delete process.env.INTERNAL_RPC_SECRET;
    } else {
      process.env.INTERNAL_RPC_SECRET = prevSecret;
    }
  }
});
