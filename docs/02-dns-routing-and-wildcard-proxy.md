# 02 — Matriks Wildcard DNS, Service Binding `vz-wildcard-proxy` & Koordinasi `wiyataxlms`

Dokumen ini menjelaskan akar masalah bentrok *wildcard route* Cloudflare Workers, pembagian kepemilikan rute tanpa konflik, perlindungan `demo.jajanan.online`, serta kode siap salin (*drop-in replacement*) untuk Worker **`vz-wildcard-proxy`** Anda.

---

## 1. Mengapa Error `Can't deploy routes that are assigned to another worker` Terjadi?

Di Cloudflare Workers:
- **Rute spesifik vs Wildcard boleh berdampingan**: Misalnya `builder.vz.gay/*` (di `vzbuilder`) tetap bisa hidup berdampingan dengan `*.vz.gay/*` (di `vz-wildcard-proxy`), karena Cloudflare selalu memilih pola yang **paling spesifik** terlebih dahulu.
- **Dua Worker TIDAK BOLEH mengklaim pola wildcard yang identik**: Saat `vzbuilder` ikut mendeklarasikan `*.orgz.top/*`, `*.kopi.pw/*`, dan `*.kaca.blog/*`, Cloudflare menolak *deploy* karena:
  - `wiyataxlms` sudah memegang `*.orgz.top/*`
  - `vz-wildcard-proxy` sudah memegang `*.kopi.pw/*` dan `*.kaca.blog/*`

### Solusi Bersih (Hub & Spoke via Service Binding)

| Rute / Zona | Worker Pemilik Route | Mekanisme Penerusan ke `vzbuilder` |
| :--- | :--- | :--- |
| `builder.vz.gay/*` | **`vzbuilder`** (Langsung) | Langsung ditangani `vzbuilder` (mengalahkan `*.vz.gay/*`) |
| `business.vz.gay/*` | **`vzbuilder`** (Langsung) | Langsung ditangani `vzbuilder` (mengalahkan `*.vz.gay/*`) |
| `go-blog.vz.gay/*` | **`vzbuilder`** (Langsung) | Langsung ditangani `vzbuilder` (mengalahkan `*.vz.gay/*`) |
| `*.jajanan.online/*` | **`vzbuilder`** (Langsung) | Langsung ditangani `vzbuilder`; khusus `demo.jajanan.online` otomatis di-proxy ke `jajananonline.pages.dev` |
| `*.kaca.blog/*` | **`vz-wildcard-proxy`** | Diteruskan internal lewat Service Binding `env.VZ_BUILDER.fetch(...)` |
| `*.kopi.pw/*` | **`vz-wildcard-proxy`** | `lovelogicai.kopi.pw` tetap ke `lovelogicai.pages.dev`; subdomain lain diteruskan ke `env.VZ_BUILDER.fetch(...)` |
| `*.orgz.top/*` | **`wiyataxlms`** (eksisting) | Lihat Bagian 5 (Jalur A atau Jalur B) |
| `goblog.vz.gay`, `kaca.blog`, `blog.vz.gay` | **`vz-wildcard-proxy`** | Redirect 301/302 ke `https://go-blog.vz.gay` |

---

## 2. Perlindungan Ganda untuk `demo.jajanan.online`

Karena `vzbuilder` memegang rute langsung `*.jajanan.online/*`, sementara `demo.jajanan.online` harus tetap menyajikan `jajananonline.pages.dev`:
1. **Otomatis di `cloudflare/worker-builder.ts`**: Permintaan ke `demo.jajanan.online` langsung dideteksi di lapisan teratas `fetch()` dan di-reverse-proxy secara transparan ke `https://jajananonline.pages.dev` (lengkap dengan rewrite header `Location`), sehingga `demo.jajanan.online` **langsung tetap hidup** begitu `vzbuilder` di-*deploy*.
2. **Opsional (Jika ingin lewat `vz-wildcard-proxy`)**: Anda juga dapat menambahkan rute spesifik `demo.jajanan.online/*` pada tab *Domains & Routes* milik `vz-wildcard-proxy`. Karena rute spesifik mengalahkan `*.jajanan.online/*`, Cloudflare akan langsung mengirim `demo.jajanan.online` ke `vz-wildcard-proxy`.

---

## 3. Matriks Eksklusivitas Subdomain 3-Arah (Strict)

Aturan ini ditegakkan di sisi UI dan server (`lib/domainRules.ts`):

| Layanan | Host Portal Kanonik | Wildcard Diizinkan | Status Lock | Catatan Khusus |
| :--- | :--- | :--- | :--- | :--- |
| **Go-Blog** | `go-blog.vz.gay` | `*.kaca.blog` | **Strict Locked** | Hanya `*.kaca.blog`; slug `go-blog`, `goblog`, `blog` dicadangkan |
| **VZ Business / Marketplace** | `business.vz.gay` (+ `builder.vz.gay` mode Business) | `*.jajanan.online` | **Strict Locked** | Khusus Marketplace SaaS; sponsor `jajanserver.com`; `demo.jajanan.online` dicadangkan & diproxy ke `jajananonline.pages.dev` |
| **VZ Web Builder (Personal)** | `builder.vz.gay` (mode Individual/Personal) | `*.orgz.top`, `*.kopi.pw` | Pilihan (2 domain) | **Dilarang** memakai `*.jajanan.online` maupun `*.kaca.blog` |

### Slug Cadangan Global & Per-Domain

- **Global (`*`)**: `www`, `api`, `admin`, `auth`, `accounts`, `mail`, `smtp`, `ftp`, `ns1`, `ns2`, `cdn`, `static`, `assets`, `status`, `support`, `billing`, `root`, `system`, `vz`
- **`jajanan.online`**: `demo`, `selfhost`, `reseller-demo`
- **`kaca.blog`**: `go-blog`, `goblog`, `blog`
- **`kopi.pw`**: `lovelogicai`, `lovelogicalai`, `bladegenerator`
- **`orgz.top`**: `wiyataxlms`, `myvault`, `qioslink-demo`, `semangatliterasi`

---

## 4. Langkah Update `vz-wildcard-proxy` (Cloudflare Dashboard — 1 Menit)

### Langkah A — Tambahkan Service Binding di `vz-wildcard-proxy`

1. Buka Cloudflare Dashboard → **Workers & Pages** → **`vz-wildcard-proxy`** → **Settings** → **Bindings**.
2. Klik **Add** → pilih **Service binding**:
   - **Variable name**: `VZ_BUILDER`
   - **Service**: `vzbuilder`
   - **Environment**: `production`
3. Klik **Save** / **Deploy**.

### Langkah B — Perbarui Kode `vz-wildcard-proxy` (Drop-In Replacement)

> **File Siap Salin Penuh (Tanpa Markdown)**: Anda dapat langsung membuka **`/docs/vz-wildcard-proxy.worker.js`** di repositori privat, klik **Copy raw file**, lalu tempel seluruh isinya ke menu **Edit code** milik Worker `vz-wildcard-proxy`.

Kode di bawah ini **mempertahankan 100%** seluruh `REDIRECT_MAP` dan `TARGET_GROUPS` eksisting Anda (`vzfiles`, `searchgay`, `lovelogicai`, `jajananonline`, `omnipostai`, `vzapp`, `wiyataxlms`), lalu menambahkan penerusan otomatis via `env.VZ_BUILDER` untuk subdomain `*.kaca.blog` dan `*.kopi.pw` (serta `*.orgz.top` jika kelak dipindahkan ke proxy):

```js
// Worker: vz-wildcard-proxy (sama persis dengan /docs/vz-wildcard-proxy.worker.js)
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

const TARGET_GROUPS = {
  "vzfiles.pages.dev": ["file.vz.gay", "files.vz.gay"],
  "searchgay.pages.dev": ["search.vz.gay"],
  "lovelogicai.pages.dev": ["lovelogicai.kopi.pw"],
  "jajananonline.pages.dev": ["demo.jajanan.online"],
  "omnipostai.pages.dev": ["omnipostai.code.vz.gay"],
  "vzapp.pages.dev": ["app.vz.gay", "play.vz.gay"],
};

const HOST_MAP = Object.entries(TARGET_GROUPS).reduce((acc, [target, hosts]) => {
  for (const host of hosts) acc[host] = target;
  return acc;
}, {});

const VZ_BUILDER_WILDCARD_SUFFIXES = [".kaca.blog", ".kopi.pw", ".orgz.top"];

function isBuilderWildcardHost(hostname) {
  return VZ_BUILDER_WILDCARD_SUFFIXES.some(
    (suffix) => hostname.endsWith(suffix) && hostname.length > suffix.length
  );
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const originalHost = url.hostname.toLowerCase();

    const redirectTargetHost = REDIRECT_MAP[originalHost];
    if (redirectTargetHost) {
      url.hostname = redirectTargetHost;
      return Response.redirect(url.toString(), 302);
    }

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

    if (env && env.VZ_BUILDER && isBuilderWildcardHost(originalHost)) {
      const headers = new Headers(request.headers);
      headers.set("X-Forwarded-Host", originalHost);
      headers.set("X-Original-Host", originalHost);
      headers.set("X-Proxy-Origin", "vz-wildcard-proxy");
      return env.VZ_BUILDER.fetch(new Request(request, { headers }));
    }

    return fetch(request);
  },
};
```

> **Catatan Apex `kaca.blog`**: Jika Anda ingin `https://kaca.blog` (tanpa subdomain) ikut dialihkan ke `https://go-blog.vz.gay`, pastikan route `kaca.blog/*` juga terdaftar di *Domains & Routes* milik `vz-wildcard-proxy` (saat ini baru `*.kaca.blog/*`).

---

## 5. Koordinasi `*.orgz.top/*` dengan Worker `wiyataxlms`

Saat ini `*.orgz.top/*` dimiliki oleh Worker **`wiyataxlms`**. Pilih salah satu dari dua jalur aman berikut sesuai arsitektur `wiyataxlms`:

### Jalur A (Paling Sederhana — jika `wiyataxlms` hanya memakai 1 host `wiyataxlms.orgz.top`)
1. Di Worker **`wiyataxlms`** → *Domains & Routes*, ubah rute `*.orgz.top/*` menjadi rute spesifik **`wiyataxlms.orgz.top/*`** (atau Custom Domain `wiyataxlms.orgz.top`).
2. Di Worker **`vz-wildcard-proxy`** → *Domains & Routes*, tambahkan rute **`*.orgz.top/*`** (zone `orgz.top`).
3. Karena kode `vz-wildcard-proxy` sudah menyertakan `.orgz.top`, semua subdomain `*.orgz.top` selain `wiyataxlms.orgz.top` otomatis masuk ke `vzbuilder`.

### Jalur B (Jika `wiyataxlms` bersifat Multi-Tenant di banyak subdomain `*.orgz.top`)
1. Biarkan rute **`*.orgz.top/*`** tetap berada di Worker **`wiyataxlms`**.
2. Di Worker **`wiyataxlms`** → *Settings → Bindings*, tambahkan Service Binding:
   - **Variable name**: `VZ_BUILDER` → **Service**: `vzbuilder`
3. Pada kode `wiyataxlms`, ketika subdomain `*.orgz.top` **tidak ditemukan** sebagai tenant LMS di database `wiyataxlms`, teruskan permintaannya ke `vzbuilder`:
   ```js
   if (env.VZ_BUILDER) {
     const headers = new Headers(request.headers);
     headers.set("X-Forwarded-Host", originalHost);
     headers.set("X-Original-Host", originalHost);
     headers.set("X-Proxy-Origin", "wiyataxlms");
     return env.VZ_BUILDER.fetch(new Request(request, { headers }));
   }
   ```

---

## 6. Pengaturan DNS & SSL Cloudflare

Pada setiap zona domain klien (`kaca.blog`, `jajanan.online`, `orgz.top`, `kopi.pw`):
1. Pastikan **SSL/TLS → Overview** berada pada mode **Full (Strict)**.
2. Pastikan **Universal SSL** aktif untuk apex dan wildcard tingkat pertama (`*.domain`).
3. Pastikan record DNS wildcard Proxied (awan oranye aktif) tersedia: `AAAA * → 100::` (atau `CNAME *` yang sudah aktif di zona tersebut).

---

## 7. Daftar Uji Verifikasi Pasca-Deploy

Setelah `vzbuilder` selesai *deploy* dan `vz-wildcard-proxy` diperbarui dengan Service Binding `VZ_BUILDER`, uji seluruh URL berikut:

| URL Uji | Jalur Routing | Hasil yang Diharapkan |
| :--- | :--- | :--- |
| `https://builder.vz.gay` | Langsung `vzbuilder` | Dasbor Hub 3-in-1 VZ Builder |
| `https://business.vz.gay` | Langsung `vzbuilder` | Dasbor VZ Business (Marketplace) |
| `https://go-blog.vz.gay` | Langsung `vzbuilder` | Dasbor Go-Blog (`*.kaca.blog`) |
| `https://goblog.vz.gay` | `vz-wildcard-proxy` (Redirect) | Redirect ke `https://go-blog.vz.gay` |
| `https://kopisenja.jajanan.online` | Langsung `vzbuilder` | Etalase publik Kopi Senja Roastery |
| `https://demo.jajanan.online` | Guard `vzbuilder` → Pages | Tetap tampil `jajananonline.pages.dev` |
| `https://catatan.kaca.blog` | `vz-wildcard-proxy` → `VZ_BUILDER` | Halaman publik blog + `/rss.xml` & `/sitemap.xml` |
| `https://kopikode.kopi.pw` | `vz-wildcard-proxy` → `VZ_BUILDER` | Halaman publik Kopi Kode Portfolio |
| `https://lovelogicai.kopi.pw` | `vz-wildcard-proxy` → Pages | Tetap tampil `lovelogicai.pages.dev` |
| `https://belumada.kaca.blog` | `vz-wildcard-proxy` → `VZ_BUILDER` | Halaman "Subdomain Belum Terdaftar" + tombol ke `https://builder.vz.gay` |
