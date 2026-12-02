import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createCustomDomainRecord,
  DNS_PROVIDER_GUIDES,
  verifyCustomDomainViaDoH,
} from './customDomains';

test('DNS_PROVIDER_GUIDES includes Cloudflare DNS only rule, Hostry, Bunny, Gcore/Edge, and Indonesian/global registrars', () => {
  const ids = new Set(DNS_PROVIDER_GUIDES.map((g) => g.id));
  assert.ok(ids.has('cloudflare'));
  assert.ok(ids.has('hostry'));
  assert.ok(ids.has('bunny'));
  assert.ok(ids.has('gcore_edge'));
  assert.ok(ids.has('id_registrars'));
  assert.ok(ids.has('global_registrars'));

  const cf = DNS_PROVIDER_GUIDES.find((g) => g.id === 'cloudflare');
  assert.equal(cf?.category, 'proxy_capable');
  assert.match(cf?.toggleActionId ?? '', /DNS only/i);
  assert.match(cf?.toggleActionId ?? '', /awan abu-abu/i);
});

test('verifyCustomDomainViaDoH detects proxied subdomain (TXT valid + A records hiding CNAME) and advises DNS only', async () => {
  const rec = createCustomDomainRecord('toko-contoh.nabhanrp.me', '605b4fd93325b7eaa0898e66');

  const mockProxiedFetch = (async (input: string | URL) => {
    const url = String(input);
    if (url.includes('type=TXT')) {
      return new Response(
        JSON.stringify({
          Status: 0,
          Answer: [{ type: 16, data: `"${rec.verificationToken}"` }],
        }),
        { status: 200 }
      );
    }
    if (url.includes('type=CNAME')) {
      return new Response(JSON.stringify({ Status: 0, Answer: [] }), { status: 200 });
    }
    return new Response(
      JSON.stringify({
        Status: 0,
        Answer: [
          { type: 1, data: '104.21.10.1' },
          { type: 1, data: '172.67.10.1' },
        ],
      }),
      { status: 200 }
    );
  }) as unknown as typeof fetch;

  const result = await verifyCustomDomainViaDoH(rec, mockProxiedFetch);
  assert.equal(result.verified, false);
  assert.equal(result.txtVerified, true);
  assert.equal(result.cnameVerified, false);
  assert.match(result.message, /DNS only/i);
  assert.match(result.message, /awan abu-abu/i);
  assert.match(result.message, /Hostry/i);
});
