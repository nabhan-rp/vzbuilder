import { ENGINE_EDGE_CACHE_TTL_BY_SERVICE } from '../../lib/edgeCache';
import { createTenantEngineWorker } from '../shared/tenantEngineCore';

/**
 * `vzbuilder-engine-blog` — Dedicated Public Engine Worker for Go-Blog sites
 * (`*.kaca.blog`, apex redirect `kaca.blog` -> `go-blog.vz.gay`, plus Go-Blog Custom Domains).
 * Edge Cache TTL: 60s + instant auto-purge on save & Cron auto-posting.
 */
const worker = createTenantEngineWorker({
  workerName: 'vzbuilder-engine-blog',
  service: 'blog',
  allowedRootDomains: ['kaca.blog'],
  defaultCacheTtlSeconds: ENGINE_EDGE_CACHE_TTL_BY_SERVICE.blog,
  enableDemoJajananProxy: false,
});

export default worker;
