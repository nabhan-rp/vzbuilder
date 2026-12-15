// Worker: vz-wildcard-proxy (Drop-in replacement siap salin ke Cloudflare Dashboard -> Edit code)
// Prasyarat di Cloudflare Dashboard -> vz-wildcard-proxy -> Settings -> Bindings:
//   - Service binding: VZ_BUILDER                 -> vzbuilder (fallback zero-downtime)
//   - Service binding: VZ_BUILDER_ENGINE_STUDIO   -> vzbuilder-engine-studio (120s TTL: *.orgz.top, *.kopi.pw)
//   - Service binding: VZ_BUILDER_ENGINE_BLOG     -> vzbuilder-engine-blog (60s TTL: *.kaca.blog)
//   - Service binding: VZ_BUILDER_ENGINE_BUSINESS -> vzbuilder-engine-business (30s TTL: *.jajanan.online)
//   - KV namespace:    TENANT_ROUTING_KV          -> id 83b1b43be8ad4ad08f784514e75d0179 (Custom Domains)

// 1A. Redirect 301 kanonik untuk domain apex & alias portal Builder (sinkron dengan middleware.ts & worker-builder.ts)
const CANONICAL_PORTAL_REDIRECTS_301 = {
  // Go-Blog apex & aliases -> go-blog.vz.gay
  "kaca.blog": "go-blog.vz.gay",
  "www.kaca.blog": "go-blog.vz.gay",
  "goblog.vz.gay": "go-blog.vz.gay",
  "blog.vz.gay": "go-blog.vz.gay",
  // VZ Web Builder Personal apex & aliases -> builder.vz.gay
  "orgz.top": "builder.vz.gay",
  "www.orgz.top": "builder.vz.gay",
  "kopi.pw": "builder.vz.gay",
  "www.kopi.pw": "builder.vz.gay",
  "webbuilder.vz.gay": "builder.vz.gay",
  "sites.vz.gay": "builder.vz.gay",
  // VZ Business Marketplace apex & aliases -> business.vz.gay
  "jajanan.online": "business.vz.gay",
  "www.jajanan.online": "business.vz.gay",
  "biz.vz.gay": "business.vz.gay",
  "marketplace.vz.gay": "business.vz.gay",
  "store.vz.gay": "business.vz.gay",
};

// 1B. Daftar domain lama/alias ekosistem lainnya (dipertahankan 100% dari versi live)
const LEGACY_REDIRECT_MAP_302 = {
  "wiyataxlms.code.vz.gay": "wiyataxlms.orgz.top",
  "wiyataxlms.vz.gay": "wiyataxlms.orgz.top",
  "portal.vz.gay": "vz.gay",
  "doc.vz.gay": "docs.vz.gay",
  "form.vz.gay": "forms.vz.gay",
  "link.vz.gay": "links.vz.gay",
  "game.vz.gay": "games.vz.gay",
};

// 2. Project Cloudflare Pages tujuan beserta daftar subdomain-nya (PRIORITAS di atas wildcard builder)
//    Catatan: `vz-gay.pages.dev` memakai Custom Domains native di Pages (`vz.gay`, `www.vz.gay`).
const TARGET_GROUPS = {
  "vzfiles.pages.dev": [
    "file.vz.gay",
    "files.vz.gay",
  ],
  "searchgay.pages.dev": [
    "search.vz.gay",
  ],
  "lovelogicai.pages.dev": [
    "lovelogicai.kopi.pw",
  ],
  "jajananonline.pages.dev": [
    "demo.jajanan.online",
  ],
  "omnipostai.pages.dev": [
    "omnipostai.code.vz.gay",
  ],
  "vzapp.pages.dev": [
    "app.vz.gay",
    "play.vz.gay",
  ],
  "vzai-landingpage.pages.dev": [
    "ai.vz.gay",
  ],
  "vzads.pages.dev": [
    "ads.vz.gay",
  ],
};

const HOST_MAP = Object.entries(TARGET_GROUPS).reduce((acc, [target, hosts]) => {
  for (const host of hosts) {
    acc[host] = target;
  }
  return acc;
}, {});

function buildForwardedRequest(request, originalHost) {
  const headers = new Headers(request.headers);
  headers.set("X-Forwarded-Host", originalHost);
  headers.set("X-Original-Host", originalHost);
  headers.set("X-Proxy-Origin", "vz-wildcard-proxy");
  return new Request(request, { headers, redirect: "manual" });
}

function pickEngineBinding(env, service) {
  if (service === "blog" && env?.VZ_BUILDER_ENGINE_BLOG) {
    return env.VZ_BUILDER_ENGINE_BLOG;
  }
  if (service === "business" && env?.VZ_BUILDER_ENGINE_BUSINESS) {
    return env.VZ_BUILDER_ENGINE_BUSINESS;
  }
  if (service === "builder" && env?.VZ_BUILDER_ENGINE_STUDIO) {
    return env.VZ_BUILDER_ENGINE_STUDIO;
  }
  // Zero-downtime fallback ke Control Plane `vzbuilder` bila binding Engine belum dipasang
  return env?.VZ_BUILDER || null;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const originalHost = url.hostname.toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");

    // Tahap 1A: Redirect 301 kanonik untuk domain apex & alias portal Builder
    const canonicalTarget = CANONICAL_PORTAL_REDIRECTS_301[originalHost];
    if (canonicalTarget) {
      url.hostname = canonicalTarget;
      return Response.redirect(url.toString(), 301);
    }

    // Tahap 1B: Tangani redirect alias ekosistem lainnya (302)
    const legacyTarget = LEGACY_REDIRECT_MAP_302[originalHost];
    if (legacyTarget) {
      url.hostname = legacyTarget;
      return Response.redirect(url.toString(), 302);
    }

    // Tahap 2: Reverse proxy untuk 8 project *.pages.dev (prioritas di atas wildcard builder:
    //          melindungi `lovelogicai.kopi.pw`, `demo.jajanan.online`, `ai.vz.gay`, `ads.vz.gay`, dll.)
    const targetHost = HOST_MAP[originalHost];
    if (targetHost) {
      url.hostname = targetHost;

      const headers = new Headers(request.headers);
      headers.set("X-Forwarded-Host", originalHost);
      headers.set("X-Original-Host", originalHost);
      headers.set("X-Proxy-Origin", "vz-wildcard-proxy");

      const response = await fetch(url.toString(), {
        method: request.method,
        headers,
        body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
        redirect: "manual",
      });

      const newHeaders = new Headers(response.headers);
      const location = newHeaders.get("Location");
      if (location && location.includes(targetHost)) {
        newHeaders.set("Location", location.replace(targetHost, originalHost));
      }

      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: newHeaders,
      });
    }

    // Tahap 3A: Teruskan wildcard tenant ke Engine Worker sesuai layanan via Service Binding (0 ms hop)
    if (originalHost.endsWith(".orgz.top") && originalHost.length > ".orgz.top".length) {
      const engine = pickEngineBinding(env, "builder");
      if (engine) return engine.fetch(buildForwardedRequest(request, originalHost));
    }
    if (originalHost.endsWith(".kopi.pw") && originalHost.length > ".kopi.pw".length) {
      const engine = pickEngineBinding(env, "builder");
      if (engine) return engine.fetch(buildForwardedRequest(request, originalHost));
    }
    if (originalHost.endsWith(".kaca.blog") && originalHost.length > ".kaca.blog".length) {
      const engine = pickEngineBinding(env, "blog");
      if (engine) return engine.fetch(buildForwardedRequest(request, originalHost));
    }
    if (originalHost.endsWith(".jajanan.online") && originalHost.length > ".jajanan.online".length) {
      const engine = pickEngineBinding(env, "business");
      if (engine) return engine.fetch(buildForwardedRequest(request, originalHost));
    }

    // Tahap 3B: Custom Domain klien via TENANT_ROUTING_KV
    if (env?.TENANT_ROUTING_KV) {
      const service = await env.TENANT_ROUTING_KV.get(`custom_domain_service:${originalHost}`);
      if (service === "blog" || service === "business" || service === "builder") {
        const engine = pickEngineBinding(env, service);
        if (engine) return engine.fetch(buildForwardedRequest(request, originalHost));
      }
      const legacyMappedHost = await env.TENANT_ROUTING_KV.get(`custom_domain:${originalHost}`);
      if (legacyMappedHost) {
        const engine = pickEngineBinding(env, "builder");
        if (engine) return engine.fetch(buildForwardedRequest(request, originalHost));
      }
    }

    // Tahap 4: Fallback bawaan untuk host lainnya
    return fetch(request);
  },
};
