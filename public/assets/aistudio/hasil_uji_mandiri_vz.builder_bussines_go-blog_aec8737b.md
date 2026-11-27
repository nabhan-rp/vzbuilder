INVENTARISI BUG builder.vz.gay, business.vz.gay, go-blog.vz.gay

BUG UI:
- Bug view mobile ada yang terpotong dan terlalu lebar (widht & height gara-gara drop down yang panjang mungkin)

Bug backend:
- Subdomain bawaan yang ada sebelumnya seoerti catatan.kaca.blog yang waktu itu sudah berhasil dibuka, sekarang error 522 lagi (apa harus setting vz-wildcard-proxy) ini saya kodenya yang saat ini, dilampirkan:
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



Bug ux:
- Blog yang dibuat, Tidak singkron, tulisannya terbit, tetapi tidak diakses, tulisan subdomain malah muncunya preview mode
- Tombol simpan ke draft hilang
- bug yang sama itu terjadi di ketiga sub domain layanan, baik bikin blog, marketplace, atau web builder umum, ketiga tetap tidak dapat dibuka
- kursor edit ketika di sharing sama orang lain, loncat-loncat (ini bug yang sama ketika desk.vz.gay sebelum difix (sepertinya bug durable object sync) terutama ketika ngedit tuisan yang di tengah-tengah (aman kalau ngedit sendiri/ga di sharing)

security issue:
- investivigasi unauthorized access, link edit berbagi, 
- file assets pastikan tidak bisa dibaca user lain, kecuali dibagikan
- blog,marketplace,web yang sudah bertuliskan terbit, subdomainnya masih bisa dicari (berpotensi duplikat/takeover)

improvements:
- assets sharing
- di assets ada list shared with me seperti di desk.vz.gay
- add audio file with compression too dengan batasan ukuran file
- add total penyimpanan yang terpakai per akun secara keseluruhan dan per file
- vikingfiles share public itu ga bisa buat embed assets ya itu kebijakan dari sana nya (kecuali akun premium dicek dari hash pengupload) jadi kalau upload assets/media ke files.vz.gay, jangan di embed, klo embed iframe bisa, tapi jangan embed assets,buat download bisa nanti ke vikingfile
- Add recycle bin featrures for sites (3 jenis) dan assets, serta konfirmasi ketika penghapusan cancel/yes , dan konfirmasi dengan mengetik seperti github ketika mengosongkan semua recycle bin. dipertahankan 14 day before auto purge. dan pastikan itu dibersihkan di db dan r2, bukan cuma di ui/frontend

referrence:
github.com/nabhan-rp/vzdesk , github.com/nabhan-rp/vzfiles, github.com/nabhan-rp/* (untuk tambahan , bila diperlukan)
