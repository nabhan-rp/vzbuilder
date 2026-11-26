# 01 — Deployment Cloudflare Workers (OpenNext Cloudflare — Staging & Produksi)

Berbeda dengan **VZ App Hub** (`app.vz.gay` / `play.vz.gay`) yang berjalan di **Cloudflare Pages** (`vzapp.pages.dev`), layanan **VZ Builder 3-in-1** (`builder.vz.gay`, `business.vz.gay`, `go-blog.vz.gay`) dideploy penuh di **Cloudflare Workers** menggunakan **`@opennextjs/cloudflare`** dengan *custom Worker wrapper* (`cloudflare/worker-builder.ts`) agar:
- Seluruh **UI Next.js 15 + API Routes + SSR** berjalan penuh di Worker (bukan sekadar JSON stub),
- **Cloudflare Cron Triggers** (`*/5 * * * *`) tetap diekspor bersama `fetch()` untuk Auto-Posting terjadwal,
- **Cloudflare D1**, **Workers KV**, dan **R2** dapat ditautkan langsung kapan saja (dengan *in-memory isolate fallback* otomatis di tahap staging sebelum database diikat),
- **Wildcard Multi-Tenant Routing** bekerja selaras tanpa bentrok dengan `vz-wildcard-proxy` dan `wiyataxlms`.

---

## 1. Pengaturan Cloudflare Workers Git Builds (WAJIB)

Pada Cloudflare Dashboard → **Workers & Pages** → **`vzbuilder`** → **Settings** → **Builds & deployments**:

| Pengaturan | Nilai Wajib | Keterangan |
| :--- | :--- | :--- |
| **Build command** | `npm run cf:build` | Menjalankan `opennextjs-cloudflare build` yang mengompilasi Next.js 15 ke `.open-next/worker.js` & `.open-next/assets` |
| **Deploy command** | `npx wrangler deploy` | Membundel `cloudflare/worker-builder.ts` (yang mengimpor `.open-next/worker.js`) + aset statis `.open-next/assets` ke Cloudflare Edge |
| **Root directory** | `/` | Root repositori GitHub `nabhan-rp/vzbuilder` |

> **Mengapa Build command harus `npm run cf:build` (bukan `npm run build`)?**
> `npm run build` hanya menjalankan `next build` (menghasilkan `.next/` untuk Node.js/AI Studio). `npm run cf:build` menjalankan adapter `@opennextjs/cloudflare` untuk menghasilkan `.open-next/worker.js` dan `.open-next/assets` yang diunggah oleh `wrangler.toml`.

---

## 2. Memahami Cloudflare Login Profile vs Cloudflare Account

Agar tidak bingung saat mengelola banyak Worker (`vzbuilder`, `vzdesk`, `vz-wildcard-proxy`, `wiyataxlms`, dll.):

- **Cloudflare User Profile (Login Email)**: Identitas login personal Anda ke dashboard Cloudflare (`dash.cloudflare.com`).
- **Cloudflare Account (Workspace / Organization Container)**: Wadah proyek di bawah User Profile tersebut (contoh: `Default account (168efe...)`).
- **Aturan Emas Ekosistem `vz.gay`**:
  - Tempatkan seluruh Worker produksi & staging yang saling terintegrasi (`vzbuilder`, `vzdesk`, `vz-wildcard-proxy`, `wiyataxlms`, dst.) di **dalam Cloudflare Account yang sama**.
  - **Cloudflare Service Bindings** (seperti `VZ_BUILDER` di `vz-wildcard-proxy`) bekerja langsung di memori edge Cloudflare (0 ms *network hop*, privat, tanpa melewati internet publik) **hanya di dalam satu Cloudflare Account yang sama**.

---

## 3. Arsitektur Binding `vzbuilder`

| Layanan Cloudflare | Nama Binding di Worker | Fungsi |
| :--- | :--- | :--- |
| **Workers + OpenNext** | `vzbuilder` (`cloudflare/worker-builder.ts`) | Membungkus `.open-next/worker.js` + resolusi wildcard tenant + proteksi `demo.jajanan.online` + `scheduled()` Cron |
| **Workers Static Assets** | `ASSETS` (`.open-next/assets`) | Menyajikan aset statis Next.js (`/_next/static/*`, font, gambar) langsung dari Edge |
| **Self Service Binding** | `WORKER_SELF_REFERENCE` → `vzbuilder` | Dibutuhkan OpenNext untuk *internal routing* dan pemicu Cron staging |
| **D1 SQLite** | `BUILDER_DB` (`cloudflare/schema.sql`) | Menyimpan tabel `sites`, `blog_posts`, `marketplace_products`, `autopost_jobs`, `autopost_logs`, `abuse_reports` |
| **Workers KV** | `TENANT_ROUTING_KV` | Cache lookup `site:<hostname>` untuk resolusi subdomain wildcard berlatensi rendah |
| **R2 Object Storage** | `BUILDER_MEDIA_R2` | Menyimpan gambar banner, foto produk marketplace, dan aset unggahan pengguna ($0 egress) |
| **Cron Triggers** | `crons = ["*/5 * * * *"]` | Mengeksekusi handler `scheduled()` setiap 5 menit untuk publikasi antrean `autopost_jobs` |

> **Catatan Staging Tanpa D1/KV**: Jika `BUILDER_DB` belum diikat pada tahap staging awal, `lib/serverStore.ts` otomatis memakai *isolate in-memory fallback* sehingga seluruh API (`POST /api/sites`, `POST /api/autopost`, pratinjau tenant) tetap berfungsi tanpa error *read-only filesystem*. Untuk persistensi permanen lintas restart isolate, ikat D1 dan KV dengan langkah di bawah ini.

---

## 4. Langkah Step-by-Step Provisioning Resource

Jalankan perintah berikut dari root repository menggunakan Wrangler CLI (pastikan sudah `npx wrangler login`):

### A. Lingkungan Staging

```bash
# 1. Buat D1, KV, dan R2 khusus staging
npx wrangler d1 create vzbuilder_db_staging
npx wrangler kv namespace create TENANT_ROUTING_KV_STAGING
npx wrangler r2 bucket create vzbuilder-media-staging

# 2. Terapkan skema SQL D1 ke staging
npx wrangler d1 execute vzbuilder_db_staging --remote --file=cloudflare/schema.sql

# 3. Set secrets staging (jangan pernah simpan nilai asli di wrangler.toml atau .env)
npx wrangler secret put AUTOPOST_WEBHOOK_SECRET --env staging
npx wrangler secret put AUTH0_CLIENT_ID --env staging
```

### B. Lingkungan Produksi

```bash
# 1. Buat D1, KV, dan R2 produksi
npx wrangler d1 create vzbuilder_db
npx wrangler kv namespace create TENANT_ROUTING_KV
npx wrangler r2 bucket create vzbuilder-media

# 2. Terapkan skema SQL D1 produksi
npx wrangler d1 execute vzbuilder_db --remote --file=cloudflare/schema.sql

# 3. Set secrets produksi
npx wrangler secret put AUTOPOST_WEBHOOK_SECRET
npx wrangler secret put AUTH0_CLIENT_ID

# 4. Build OpenNext & Deploy Worker vzbuilder
npm run cf:deploy
```

---

## 5. Contoh Penambahan Blok `[env.staging]` di `wrangler.toml`

```toml
[env.staging]
name = "vzbuilder-staging"
workers_dev = true

[[env.staging.services]]
binding = "WORKER_SELF_REFERENCE"
service = "vzbuilder-staging"

[env.staging.vars]
APP_BUILDER_DOMAIN = "staging-builder.vz.gay"
APP_BUSINESS_DOMAIN = "staging-business.vz.gay"
APP_BLOG_DOMAIN = "staging-goblog.vz.gay"
AUTH0_DOMAIN = "accounts.vz.gay"
SPONSOR_DOMAIN = "jajanserver.com"
COMPANY_NAME = "PT Galeri Langkah Bahagia Yuwana"
COMPANY_BRAND = "galbay"

[[env.staging.d1_databases]]
binding = "BUILDER_DB"
database_name = "vzbuilder_db_staging"
database_id = "<STAGING_D1_DATABASE_ID>"

[[env.staging.kv_namespaces]]
binding = "TENANT_ROUTING_KV"
id = "<STAGING_KV_NAMESPACE_ID>"

[[env.staging.r2_buckets]]
binding = "BUILDER_MEDIA_R2"
bucket_name = "vzbuilder-media-staging"
```

Deploy staging dengan:

```bash
npm run cf:build && npx wrangler deploy --env staging
```

---

## 6. Konfigurasi Webhook Auto-Posting (Sisi Server)

Endpoint webhook `POST /api/autopost/webhook/[siteId]` memverifikasi header `Authorization: Bearer <TOKEN>` menggunakan perbandingan *constant-time* terhadap `process.env.AUTOPOST_WEBHOOK_SECRET`.

```bash
curl -X POST https://builder.vz.gay/api/autopost/webhook/<SITE_ID> \
  -H "Authorization: Bearer $AUTOPOST_WEBHOOK_SECRET" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Rilis Otomatis",
    "excerpt": "Ringkasan singkat artikel atau produk",
    "content": "Isi lengkap artikel Markdown atau deskripsi produk."
  }'
```

> Jangan pernah menampilkan nama variabel lingkungan server `$AUTOPOST_WEBHOOK_SECRET` ataupun nilai token asli pada UI publik.
