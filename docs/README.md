# VZ Builder — Dokumentasi Internal Developer (`/docs`)

> **INTERNAL ONLY — PRIVATE GITHUB REPOSITORY**
> Seluruh berkas di dalam folder `/docs` hanya diperuntukkan bagi developer dan pengelola infrastruktur **PT Galeri Langkah Bahagia Yuwana (`galbay`)**. Folder ini **tidak pernah** diimpor ke bundel aplikasi Next.js/Workers dan **tidak boleh** ditampilkan pada antarmuka publik (`builder.vz.gay`, `business.vz.gay`, `go-blog.vz.gay`).

---

## Indeks Dokumentasi

1. **[01 — Deployment Cloudflare Workers (Staging & Produksi)](./01-cloudflare-workers-deployment.md)**
   Panduan penuh deployment Worker `vzbuilder` (D1 SQLite, Workers KV, R2 Object Storage, Cron Triggers `*/5 * * * *`, Secrets, serta pemisahan Cloudflare Login Profile vs Cloudflare Account).
2. **[02 — Matriks Wildcard DNS, Service Binding `vz-wildcard-proxy` & `wiyataxlms`](./02-dns-routing-and-wildcard-proxy.md)**
   Aturan eksklusivitas 3-arah subdomain wildcard, proteksi `demo.jajanan.online` / `lovelogicai.kopi.pw` / `wiyataxlms.orgz.top`, panduan Service Binding `VZ_BUILDER`, dan daftar uji verifikasi pasca-deploy.
   - Skrip siap salin penuh untuk dashboard `vz-wildcard-proxy`: **[`vz-wildcard-proxy.worker.js`](./vz-wildcard-proxy.worker.js)**
3. **[03 — Integrasi Lintas Layanan & Cross-Worker (`vz.gay`)](./03-cross-service-ecosystem-integration.md)**
   Step-by-step menghubungkan antar-Worker dalam satu Cloudflare Account menggunakan **Cloudflare Service Bindings**, konfigurasi **Auth0 SSO** (`accounts.vz.gay` / tenant `galbay`), serta peta layanan aktif (`vz.gay`, `app.vz.gay` / `play.vz.gay`, `desk.vz.gay`, `mail.vz.gay`, `files.vz.gay`, `links.vz.gay`, `builder.vz.gay`).
4. **[04 — Panduan Menambah Layanan Masa Depan (`games.vz.gay` & `myaccount.vz.gay`)](./04-onboarding-future-services.md)**
   Blueprint onboarding layanan baru yang belum aktif serta pola arsitektur agar layanan yang jalan hari ini dapat langsung terhubung ke portal akun pusat `myaccount.vz.gay` tanpa migrasi database ulang.

---

## Ringkasan Audit Pre-Staging (UI Publik vs Internal)

| Informasi | Status UI Publik | Lokasi Dokumentasi Internal |
| :--- | :--- | :--- |
| Binding Cloudflare (`BUILDER_DB`, `TENANT_ROUTING_KV`, `BUILDER_MEDIA_R2`) | Dihapus dari UI publik | `docs/01-cloudflare-workers-deployment.md` |
| Perintah Wrangler CLI & konfigurasi `wrangler.toml` | Dihapus dari UI publik | `docs/01-cloudflare-workers-deployment.md` |
| Sintaks Cron internal (`*/5 * * * *`) & nama env `$AUTOPOST_WEBHOOK_SECRET` | Diganti istilah/placeholder ramah pengguna | `docs/01-cloudflare-workers-deployment.md` |
| Matriks DNS internal & kode Worker `vz-wildcard-proxy` | Dihapus dari UI publik | `docs/02-dns-routing-and-wildcard-proxy.md` |
| Auth0 Tenant (`galbay`), `sub` internal, & Allowed Callback URLs | Dihapus dari UI publik | `docs/03-cross-service-ecosystem-integration.md` |
| Transparansi Sub-Prosesor Hukum (Cloudflare, Auth0, JajanServer — UU PDP) | Dipertahankan (bahasa legal non-teknis) | `lib/legalData.ts` |

---

## Checklist Cepat Sebelum Deploy ke Staging

- [ ] Pastikan repository GitHub berstatus **Private** sebelum mendorong folder `/docs`.
- [ ] Pastikan tidak ada secret literal yang di-commit (`.env.local` tetap di `.gitignore`).
- [ ] Buat resource staging terpisah (`vzbuilder_db_staging`, `TENANT_ROUTING_KV_STAGING`, `vzbuilder-media-staging`) agar data uji coba tidak bercampur dengan produksi.
- [ ] Set secret Worker via `npx wrangler secret put AUTOPOST_WEBHOOK_SECRET` dan `npx wrangler secret put AUTH0_CLIENT_ID`.
- [ ] Uji validasi eksklusivitas subdomain (`builder` personal ditolak di `.jajanan.online` & `.kaca.blog`; `business` terkunci di `.jajanan.online`; `blog` terkunci di `.kaca.blog`).
- [ ] Pastikan tidak ada bentrok route di Cloudflare antara `vzbuilder` dan `vz-wildcard-proxy`.
