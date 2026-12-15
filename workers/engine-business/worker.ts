import { ENGINE_EDGE_CACHE_TTL_BY_SERVICE } from '../../lib/edgeCache';
import { createTenantEngineWorker } from '../shared/tenantEngineCore';

/**
 * `vzbuilder-engine-business` — Dedicated Public Engine Worker for VZ Business Marketplace sites
 * (`*.jajanan.online`, transparent `demo.jajanan.online` guard, apex redirect `jajanan.online` -> `business.vz.gay`,
 * plus Marketplace Custom Domains).
 * Edge Cache TTL: 30s + instant auto-purge on product/stock updates.
 */
const worker = createTenantEngineWorker({
  workerName: 'vzbuilder-engine-business',
  service: 'business',
  allowedRootDomains: ['jajanan.online'],
  defaultCacheTtlSeconds: ENGINE_EDGE_CACHE_TTL_BY_SERVICE.business,
  enableDemoJajananProxy: true,
});

export default worker;
