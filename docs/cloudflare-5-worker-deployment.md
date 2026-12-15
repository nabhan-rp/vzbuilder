# Panduan Deploy 5 Workers `vzbuilder` di Cloudflare (Zero-Downtime)

Dokumen ini menjelaskan urutan deploy **1-kali setup** untuk arsitektur **Tahap 2 — Skema 5 Workers** dalam 1 monorepo `vzbuilder` tanpa downtime dan tanpa konflik rute dengan layanan ekosistem VZ lainnya (`vzstudio` / `vzmedia` tetap memegang `media.vz.gay/*`).

---

## 1. Peta 5 Workers & Pembagian Tanggung Jawab

| Worker Name | Path Config Wrangler | Domain / Rute Publik | Edge Cache TTL | Binding Utama |
| :--- | :--- | :--- | :--- | :--- |
| **`vzbuilder`** | `wrangler.toml` (root) | `builder.vz.gay/*`, `business.vz.gay/*`, `go-blog.vz.gay/*` (Control Plane 3-in-1 + SSR fallback + DO + Cron) | — | Semua D1 shard, `TENANT_ROUTING_KV`, `BUILDER_MEDIA_R2`, `SITE_COLLAB_ROOM`, Service Binding ke 4 Worker saudara |
| **`vzbuilder-engine-studio`** | `workers/engine-studio/wrangler.toml` | `*.orgz.top`, `*.kopi.pw`, Custom Domains milik Studio (via `vz-wildcard-proxy`) | **120 detik** | `BUILDER_STUDIO_DB`, `BUILDER_DB` (fallback), `TENANT_ROUTING_KV`, `VZ_BUILDER` |
| **`vzbuilder-engine-blog`** | `workers/engine-blog/wrangler.toml` | `*.kaca.blog`, Custom Domains milik Go-Blog (via `vz-wildcard-proxy`) | **60 detik** | `BUILDER_BLOG_DB`, `BUILDER_DB` (fallback), `TENANT_ROUTING_KV`, `VZ_BUILDER` |
| **`vzbuilder-engine-business`** | `workers/engine-business/wrangler.toml` | `*.jajanan.online` + proxy `demo.jajanan.online`, Custom Domains milik Business (via `vz-wildcard-proxy`) | **30 detik** | `BUILDER_BUSINESS_DB`, `BUILDER_DB` (fallback), `TENANT_ROUTING_KV`, `VZ_BUILDER` |
| **`vzbuilder-media`** | `workers/media-gateway/wrangler.toml` | **TIDAK ADA rute publik** (`workers_dev = false`, headless internal via Service Binding `VZBUILDER_MEDIA`) | — | `BUILDER_MEDIA_R2`, `BUILDER_MEDIA_DB`, `BUILDER_DB`, `TENANT_ROUTING_KV` |

> **Catatan Kritis Anti-Konflik Rute**: `vzbuilder-media` **sengaja tidak memiliki `routes`** dan **tidak pernah mengklaim `media.vz.gay/*`**, karena `media.vz.gay/*` sudah dimiliki oleh Worker `vzmedia` di repositori `vzstudio`. Pengiriman aset publik `vzbuilder` langsung melalui R2 Public CDN (`https://builder.vz.cdn.jajanserver.biz.id/public/...`) yang sudah dilindungi WAF Custom Rule.

---

## 2. Pengaturan Cloudflare Workers Builds (Git Integration & Watch Paths)

Hubungkan repositori Git yang sama ke **5 proyek Workers** di Cloudflare Dashboard (**Workers & Pages → Create → Connect to Git**). Gunakan **Build Watch Paths** (selalu dihitung dari **root repository Git**, bukan dari `Root directory` sub-worker, dan mendukung sintaks glob `**` seperti bawaan UI `node_modules/**`) agar setiap `git push` hanya membangun Worker yang file-nya benar-benar berubah:

### A. Worker `vzbuilder` (Control Plane — sudah ada)
- **Root directory**: `/`
- **Build command**: `npm run cf:build`
- **Deploy command**: `npx wrangler deploy`
- **Watch Paths (Include)**:
  - `app/**`
  - `components/**`
  - `lib/**`
  - `cloudflare/**`
  - `middleware.ts`
  - `next.config.ts`
  - `wrangler.toml`
  - `package.json`

### B. Worker `vzbuilder-engine-studio`
- **Root directory**: `/workers/engine-studio` *(wajib agar Cloudflare membaca `workers/engine-studio/wrangler.toml`, bukan `wrangler.toml` di root)*
- **Build command**: *(kosongkan / tidak perlu build Next.js)*
- **Deploy command**: `npx wrangler deploy` *(JANGAN tambahkan `-c workers/...` karena sudah masuk ke Root directory)*
- **Watch Paths (Include — relatif dari root repo Git)**:
  - `workers/engine-studio/**`
  - `workers/shared/**`
  - `lib/domainRules.ts`
  - `lib/edgeCache.ts`
  - `lib/d1Router.ts`
  - `lib/mediaDeliverySecurity.ts`
  - `lib/safeMarkdown.ts`
  - `lib/seoEngine.ts`
  - `lib/types.ts`

### C. Worker `vzbuilder-engine-blog`
- **Root directory**: `/workers/engine-blog`
- **Build command**: *(kosongkan)*
- **Deploy command**: `npx wrangler deploy`
- **Watch Paths (Include — relatif dari root repo Git)**:
  - `workers/engine-blog/**`
  - `workers/shared/**`
  - `lib/domainRules.ts`
  - `lib/edgeCache.ts`
  - `lib/d1Router.ts`
  - `lib/mediaDeliverySecurity.ts`
  - `lib/safeMarkdown.ts`
  - `lib/seoEngine.ts`
  - `lib/types.ts`

### D. Worker `vzbuilder-engine-business`
- **Root directory**: `/workers/engine-business`
- **Build command**: *(kosongkan)*
- **Deploy command**: `npx wrangler deploy`
- **Watch Paths (Include — relatif dari root repo Git)**:
  - `workers/engine-business/**`
  - `workers/shared/**`
  - `lib/domainRules.ts`
  - `lib/edgeCache.ts`
  - `lib/d1Router.ts`
  - `lib/mediaDeliverySecurity.ts`
  - `lib/safeMarkdown.ts`
  - `lib/seoEngine.ts`
  - `lib/types.ts`

### E. Worker `vzbuilder-media`
- **Root directory**: `/workers/media-gateway`
- **Build command**: *(kosongkan)*
- **Deploy command**: `npx wrangler deploy`
- **Watch Paths (Include — relatif dari root repo Git)**:
  - `workers/media-gateway/**`
  - `lib/mediaBinaryValidation.ts`
  - `lib/mediaDeliverySecurity.ts`
  - `lib/mediaManager.ts`
  - `lib/identityOwnership.ts`
  - `lib/edgeCache.ts`
  - `lib/d1Router.ts`
  - `lib/types.ts`

---

## 3. Urutan Deploy Zero-Downtime

Ikuti urutan ini pada deploy pertama kali agar Cloudflare tidak menolak Service Binding sebelum Worker target eksis:

1. **Deploy 4 Worker baru terlebih dahulu** (masih tanpa traffic publik; `vzbuilder` lama tetap melayani 100% traffic):
   ```bash
   npm run cf:deploy:engines
   npm run cf:deploy:media
   ```
2. **Pasang Secret `INTERNAL_RPC_SECRET` yang identik** di kelima Worker (pakai nilai random 32+ byte yang sama dengan ekosistem VZ):
   ```bash
   npx wrangler secret put INTERNAL_RPC_SECRET -c wrangler.toml
   npx wrangler secret put INTERNAL_RPC_SECRET -c workers/engine-studio/wrangler.toml
   npx wrangler secret put INTERNAL_RPC_SECRET -c workers/engine-blog/wrangler.toml
   npx wrangler secret put INTERNAL_RPC_SECRET -c workers/engine-business/wrangler.toml
   npx wrangler secret put INTERNAL_RPC_SECRET -c workers/media-gateway/wrangler.toml
   ```
3. **Aktifkan (uncomment) Service Bindings di `wrangler.toml` root**:
   Buka komentar blok `VZ_BUILDER_ENGINE_STUDIO`, `VZ_BUILDER_ENGINE_BLOG`, `VZ_BUILDER_ENGINE_BUSINESS`, dan `VZBUILDER_MEDIA` di `wrangler.toml`, lalu deploy ulang Control Plane:
   ```bash
   npm run cf:deploy
   ```
   Setelah langkah ini aktif:
   - Setiap kali user menyimpan/mempublikasikan situs di dashboard, `vzbuilder` otomatis mengirim auto-purge Edge Cache langsung ke Engine yang sesuai.
   - Operasi upload/stream/mirror/delete/import media otomatis didelegasikan ke `vzbuilder-media` (terisolasi RAM-nya dari Next.js).
4. **Arahkan traffic wildcard & Custom Domain di `vz-wildcard-proxy` (1 kali saja)** menggunakan panduan di Bagian 4.

---

## 4. Konfigurasi 1-Kali pada `vz-wildcard-proxy` (Cloudflare Dashboard → Edit code)

### A. Tambahkan Binding di Cloudflare Dashboard → `vz-wildcard-proxy` → **Settings → Bindings**

Pertahankan Service Binding lama **`VZ_BUILDER`** (`vzbuilder`) sebagai fallback zero-downtime, lalu tambahkan 4 binding berikut:

1. **Service binding**: Variable name `VZ_BUILDER_ENGINE_STUDIO` → Service `vzbuilder-engine-studio` → Environment `production`
2. **Service binding**: Variable name `VZ_BUILDER_ENGINE_BLOG` → Service `vzbuilder-engine-blog` → Environment `production`
3. **Service binding**: Variable name `VZ_BUILDER_ENGINE_BUSINESS` → Service `vzbuilder-engine-business` → Environment `production`
4. **KV namespace**: Variable name `TENANT_ROUTING_KV` → Namespace ID `83b1b43be8ad4ad08f784514e75d0179`

### B. Drop-in Replacement Lengkap `vz-wildcard-proxy` (Siap Salin ke Dashboard → Edit code)

Kode di bawah ini mempertahankan **100%** seluruh mapping Cloudflare Pages aktif (`vzfiles`, `searchgay`, `lovelogicai`, `jajananonline`, `omnipostai`, `vzapp`, `vzai-landingpage`, `vzads`) dan seluruh redirect lama (`wiyataxlms.*`, `portal/doc/form/link/game.vz.gay`), sekaligus menambahkan:
- Redirect **301** kanonik untuk seluruh domain apex & alias portal (`kaca.blog`, `orgz.top`, `kopi.pw`, `jajanan.online`, `www.*`, `goblog.vz.gay`, `blog.vz.gay`, dll.).
- Routing wildcard langsung ke 3 Engine Worker baru (`STUDIO` 120s, `BLOG` 60s, `BUSINESS` 30s) dengan **fallback otomatis ke `VZ_BUILDER`** apabila salah satu Engine belum terpasang.
- Routing Custom Domain klien via `TENANT_ROUTING_KV`.

```js
// Worker: vz-wildcard-proxy (Drop-in replacement siap salin ke Cloudflare Dashboard -> Edit code)
// Prasyarat di Cloudflare Dashboard -> vz-wildcard-proxy -> Settings -> Bindings:
//   - Service binding: VZ_BUILDER                 -> vzbuilder (fallback zero-downtime)
//   - Service binding: VZ_BUILDER_ENGINE_STUDIO   -> vzbuilder-engine-studio
//   - Service binding: VZ_BUILDER_ENGINE_BLOG     -> vzbuilder-engine-blog
//   - Service binding: VZ_BUILDER_ENGINE_BUSINESS -> vzbuilder-engine-business
//   - KV namespace:    TENANT_ROUTING_KV          -> id 83b1b43be8ad4ad08f784514e75d0179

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

// 1B. Daftar domain lama/alias ekosistem lainnya (dipertahankan 100% dari versi sebelumnya)
const LEGACY_REDIRECT_MAP_302 = {
  "wiyataxlms.code.vz.gay": "wiyataxlms.orgz.top",
  "wiyataxlms.vz.gay": "wiyataxlms.orgz.top",
  "portal.vz.gay": "vz.gay",
  "doc.vz.gay": "docs.vz.gay",
  "form.vz.gay": "forms.vz.gay",
  "link.vz.gay": "links.vz.gay",
  "game.vz.gay": "games.vz.gay",
};

// 2. Project Cloudflare Pages tujuan beserta daftar subdomain-nya (prioritas DI ATAS wildcard builder)
//    Catatan: `vz-gay.pages.dev` menggunakan Custom Domains native Pages (`vz.gay`, `www.vz.gay`)
const TARGET_GROUPS = {
  "vzfiles.pages.dev": ["file.vz.gay", "files.vz.gay"],
  "searchgay.pages.dev": ["search.vz.gay"],
  "lovelogicai.pages.dev": ["lovelogicai.kopi.pw"],
  "jajananonline.pages.dev": ["demo.jajanan.online"],
  "omnipostai.pages.dev": ["omnipostai.code.vz.gay"],
  "vzapp.pages.dev": ["app.vz.gay", "play.vz.gay"],
  "vzai-landingpage.pages.dev": ["ai.vz.gay"],
  "vzads.pages.dev": ["ads.vz.gay"],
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

    // Tahap 1A: Redirect 301 kanonik apex & alias portal Builder
    const canonicalTarget = CANONICAL_PORTAL_REDIRECTS_301[originalHost];
    if (canonicalTarget) {
      url.hostname = canonicalTarget;
      return Response.redirect(url.toString(), 301);
    }

    // Tahap 1B: Redirect alias ekosistem lainnya (302)
    const legacyTarget = LEGACY_REDIRECT_MAP_302[originalHost];
    if (legacyTarget) {
      url.hostname = legacyTarget;
      return Response.redirect(url.toString(), 302);
    }

    // Tahap 2: Reverse proxy untuk 8 project *.pages.dev (PRIORITAS di atas wildcard builder:
    //          melindungi `lovelogicai.kopi.pw`, `demo.jajanan.online`, dll.)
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

    // Tahap 3: Teruskan wildcard tenant ke Engine Worker sesuai layanan via Service Binding (0 ms hop)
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
```

> **Jaring Pengaman Ganda**: Selain prioritas `HOST_MAP` di `vz-wildcard-proxy`, `lovelogicai.kopi.pw` kini juga dilindungi langsung di `vzbuilder-engine-studio` dan `cloudflare/worker-builder.ts` (sama seperti `demo.jajanan.online` di `vzbuilder-engine-business`). Jika ada Custom Domain lama yang belum memiliki key `custom_domain_service:<host>`, `vzbuilder-engine-studio` tetap meneruskannya secara transparan tanpa 404.

---

## 5. Cara Layanan VZ Lain (`vzphotos`, `vzmedia`, `vzdesk`) Mengimpor Media ke `vzbuilder`

Tambahkan Service Binding berikut di `wrangler.toml` layanan pengirim (mis. `vzphotos`):

```toml
[[services]]
binding = "VZBUILDER_MEDIA"
service = "vzbuilder-media"
```

Lalu kirim `POST https://internal.media.vzbuilder.local/internal/v1/media/import` dengan `multipart/form-data` (`file`, opsional `siteId`, `name`) dan header standar Akun VZ:
- `X-VZ-Internal-Secret: <INTERNAL_RPC_SECRET>`
- `X-VZ-Source-Service: vzphotos`
- `X-VZ-User-Sub: <sub pengguna>`
- `X-VZ-User-Email: <email pengguna>`

Keamanan bawaan `vzbuilder-media`:
- Menolak input URL eksternal (`sourceUrl` / `remoteUrl` / `url`) dengan `400` (anti-SSRF).
- Memvalidasi magic-bytes file dan mensanitasi SVG secara otomatis.
- Deduplikasi otomatis per akun berbasis SHA-256 (hemat kuota R2).
- Semua media impor selalu masuk sebagai **`visibility: "private"`** di prefix `media/` (tidak pernah otomatis publik di CDN sebelum pengguna memasang & mempublikasikannya di situs).
