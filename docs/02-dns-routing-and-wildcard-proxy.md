# 02 — Matriks Wildcard DNS & Aturan `vz-wildcard-proxy`

Dokumen ini menyimpan seluruh aturan routing domain kanonik, eksklusivitas subdomain wildcard 3-arah, serta kode pengalihan 301 untuk Worker terpisah **`vz-wildcard-proxy`** (dipindahkan dari UI publik agar arsitektur routing internal tetap privat).

---

## 1. Pemisahan Tanggung Jawab Worker

Untuk mencegah konflik pola rute (*route collision*) di Cloudflare Workers:

- **Worker `vzbuilder` (Repo ini)** hanya mengklaim:
  - 3 Host Portal Kanonik: `builder.vz.gay/*`, `business.vz.gay/*`, `go-blog.vz.gay/*`
  - 4 Zona Wildcard Klien: `*.kaca.blog/*`, `*.jajanan.online/*`, `*.orgz.top/*`, `*.kopi.pw/*`
- **Worker `vz-wildcard-proxy` (Worker terpisah di akun Cloudflare yang sama)** menangani seluruh alias typo & root redirect:
  - `goblog.vz.gay/*` → `301 https://go-blog.vz.gay`
  - `blog.vz.gay/*` → `301 https://go-blog.vz.gay`
  - `kaca.blog/*` dan `www.kaca.blog/*` → `301 https://go-blog.vz.gay`

---

## 2. Matriks Eksklusivitas Subdomain 3-Arah (Strict)

Aturan ini ditegakkan secara identik di sisi UI (`CreateSiteModal`, `VisualBuilder`) dan server (`POST /api/sites`, `PATCH /api/sites/[id]`) melalui `lib/domainRules.ts`:

| Layanan | Host Portal Kanonik | Wildcard Diizinkan | Status Lock | Catatan Khusus |
| :--- | :--- | :--- | :--- | :--- |
| **Go-Blog** | `go-blog.vz.gay` | `*.kaca.blog` | **Strict Locked** | Tidak dapat memakai domain lain; slug `go-blog`, `goblog`, `blog` dicadangkan |
| **VZ Business / Marketplace** | `business.vz.gay` (+ `builder.vz.gay` mode Business) | `*.jajanan.online` | **Strict Locked** | Khusus Marketplace SaaS; sponsor `jajanserver.com`; `demo.jajanan.online` dicadangkan untuk demo self-hosted |
| **VZ Web Builder (Personal)** | `builder.vz.gay` (mode Individual/Personal) | `*.orgz.top`, `*.kopi.pw` | Pilihan (2 domain) | **Dilarang** memakai `*.jajanan.online` maupun `*.kaca.blog` |

### Slug Cadangan Global & Per-Domain

- **Global (`*`)**: `www`, `api`, `admin`, `auth`, `accounts`, `mail`, `smtp`, `ftp`, `ns1`, `ns2`, `cdn`, `static`, `assets`, `status`, `support`, `billing`, `root`, `system`, `vz`
- **`jajanan.online`**: `demo`, `selfhost`, `reseller-demo`
- **`kaca.blog`**: `go-blog`, `goblog`, `blog`
- **`kopi.pw`**: `lovelogicalai`, `bladegenerator`
- **`orgz.top`**: `myvault`, `qioslink-demo`, `semangatliterasi`

---

## 3. Pengaturan DNS & SSL Cloudflare

Pada setiap zona domain klien (`kaca.blog`, `jajanan.online`, `orgz.top`, `kopi.pw`):

1. Buka **SSL/TLS → Overview** dan pastikan mode enkripsi adalah **Full (Strict)**.
2. Pastikan **Universal SSL** aktif untuk apex dan wildcard tingkat pertama (`*.domain`).
3. Tambahkan record DNS Proxied (awan oranye aktif) di masing-masing zona:
   - `AAAA` `@` → `100::` (Proxied) — khusus untuk zone root jika dilayani oleh Worker (`vz-wildcard-proxy`).
   - `AAAA` `*` → `100::` (Proxied) — agar seluruh wildcard `*.<domain>` masuk ke Cloudflare Edge Route `vzbuilder`.

---

## 4. Kode Redirect Alias 301 untuk `vz-wildcard-proxy`

Salin potongan handler berikut ke dalam Worker **`vz-wildcard-proxy`** Anda (dan pasang route `goblog.vz.gay/*`, `blog.vz.gay/*`, `kaca.blog/*`, `www.kaca.blog/*` hanya pada Worker `vz-wildcard-proxy`):

```js
// Worker: vz-wildcard-proxy
// Mengalihkan seluruh alias & root ke host kanonik https://go-blog.vz.gay (1-hop 301)
// Pathname dan query string tetap dipertahankan agar deep link tidak rusak.
const GO_BLOG_ALIASES = new Set([
  'goblog.vz.gay',
  'blog.vz.gay',
  'kaca.blog',
  'www.kaca.blog',
]);

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const host = url.hostname.toLowerCase();

    if (GO_BLOG_ALIASES.has(host)) {
      const target = new URL(url.pathname + url.search, 'https://go-blog.vz.gay');
      return Response.redirect(target.toString(), 301);
    }

    // Lanjutkan ke aturan proxy layanan vz.gay lainnya...
    return new Response('Not Found', { status: 404 });
  },
};
```
