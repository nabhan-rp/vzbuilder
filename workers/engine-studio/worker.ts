import { ENGINE_EDGE_CACHE_TTL_BY_SERVICE } from '../../lib/edgeCache';
import { createTenantEngineWorker } from '../shared/tenantEngineCore';

/**
 * `vzbuilder-engine-studio` — Dedicated Public Engine Worker for Personal Web Builder sites
 * (`*.orgz.top`, `*.kopi.pw`, plus Custom Domains owned by `builder` sites).
 * Edge Cache TTL: 120s + instant auto-purge from Control Plane (`vzbuilder`).
 */
const worker = createTenantEngineWorker({
  workerName: 'vzbuilder-engine-studio',
  service: 'builder',
  allowedRootDomains: ['orgz.top', 'kopi.pw'],
  defaultCacheTtlSeconds: ENGINE_EDGE_CACHE_TTL_BY_SERVICE.builder,
  enableDemoJajananProxy: false,
  protectedPagesHosts: {
    'lovelogicai.kopi.pw': 'lovelogicai.pages.dev',
  },
});

export default worker;
