// Worker: vz-wildcard-proxy (Drop-in replacement siap salin ke Cloudflare Dashboard -> Edit code)
// Prasyarat di Cloudflare Dashboard -> vz-wildcard-proxy -> Settings -> Bindings:
//   Add Service binding -> Variable name: VZ_BUILDER -> Service: vzbuilder -> Environment: production

// 1. Daftar domain lama/alias yang langsung di-redirect ke domain tujuan
const REDIRECT_MAP = {
  "wiyataxlms.code.vz.gay": "wiyataxlms.orgz.top",
  "wiyataxlms.vz.gay": "wiyataxlms.orgz.top",
  "portal.vz.gay": "vz.gay",
  "kaca.blog": "go-blog.vz.gay",
  "www.kaca.blog": "go-blog.vz.gay",
  "blog.vz.gay": "go-blog.vz.gay",
  "goblog.vz.gay": "go-blog.vz.gay",
  "doc.vz.gay": "docs.vz.gay",
  "form.vz.gay": "forms.vz.gay",
  "link.vz.gay": "links.vz.gay",
  "game.vz.gay": "games.vz.gay",
};

// 2. Project Cloudflare Pages tujuan beserta daftar subdomain-nya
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
};

const HOST_MAP = Object.entries(TARGET_GROUPS).reduce((acc, [target, hosts]) => {
  for (const host of hosts) {
    acc[host] = target;
  }
  return acc;
}, {});

// 3. Zona wildcard tenant yang diteruskan ke Worker `vzbuilder` via Service Binding `VZ_BUILDER`
const VZ_BUILDER_WILDCARD_SUFFIXES = [
  ".kaca.blog",
  ".kopi.pw",
  ".orgz.top",
];

function isBuilderWildcardHost(hostname) {
  return VZ_BUILDER_WILDCARD_SUFFIXES.some(
    (suffix) => hostname.endsWith(suffix) && hostname.length > suffix.length
  );
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const originalHost = url.hostname.toLowerCase();

    // Tahap 1: Tangani redirect alias ke domain kanonik
    const redirectTargetHost = REDIRECT_MAP[originalHost];
    if (redirectTargetHost) {
      url.hostname = redirectTargetHost;
      return Response.redirect(url.toString(), 302);
    }

    // Tahap 2: Tangani reverse proxy untuk *.pages.dev (prioritas di atas wildcard builder)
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

    // Tahap 3: Teruskan wildcard tenant (*.kaca.blog, *.kopi.pw, *.orgz.top) ke `vzbuilder`
    // menggunakan Cloudflare Service Binding (0 ms hop, privat di akun Cloudflare yang sama)
    if (env && env.VZ_BUILDER && isBuilderWildcardHost(originalHost)) {
      const headers = new Headers(request.headers);
      headers.set("X-Forwarded-Host", originalHost);
      headers.set("X-Original-Host", originalHost);
      headers.set("X-Proxy-Origin", "vz-wildcard-proxy");

      const forwardedRequest = new Request(request, { headers });
      return env.VZ_BUILDER.fetch(forwardedRequest);
    }

    // Tahap 4: Fallback bawaan untuk host lainnya
    return fetch(request);
  },
};
