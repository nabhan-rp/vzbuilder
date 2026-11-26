# 01 — Deployment Cloudflare Workers (Staging & Produksi)

Berbeda dengan **VZ App Hub** (`app.vz.gay` / `play.vz.gay`) yang dapat berjalan di **Cloudflare Pages**, layanan **VZ Builder 3-in-1** (`builder.vz.gay`, `business.vz.gay`, `go-blog.vz.gay`) dideploy penuh di **Cloudflare Workers** karena membutuhkan kombinasi:
- **Cloudflare D1** (SQLite database untuk situs, artikel blog, katalog produk, antrean auto-post, log, dan tiket abuse),
- **Workers KV** (cache resolusi hostname wildcard sub-milidetik),
- **Cloudflare R2** (object storage media situs, foto produk, dan arsip RSS tanpa biaya egress),
- **Cloudflare Cron Triggers** (`*/5 * * * *`) untuk mesin Auto-Posting terjadwal, serta
- **Wildcard Multi-Tenant Routing** lintas 4 zona domain klien (`*.kaca.blog`, `*.jajanan.online`, `*.orgz.top`, `*.kopi.pw`).

---

## 1. Memahami Cloudflare Login Profile vs Cloudflare Account

Agar tidak bingung saat mengelola banyak Worker (`vzbuilder`, `vzdesk`, `vzmail`, `vzfiles`, `vz-wildcard-proxy`, dll.):

- **Cloudflare User Profile (Login Email)**: Identitas login personal Anda ke dashboard Cloudflare (`dash.cloudflare.com`).
- **Cloudflare Account (Workspace / Organization Container)**: Wadah proyek di bawah User Profile tersebut (analoginya mirip *Vercel Team/Account*, namun di Cloudflare Anda dapat membuat beberapa Account sekaligus tanpa batasan ketat 1 akun gratis).
- **Aturan Emas Ekosistem `vz.gay`**:
  - Tempatkan seluruh Worker produksi & staging yang saling terintegrasi (`vzbuilder`, `vzdesk`, `vzmail`, `vzfiles`, `vz-wildcard-proxy`, dst.) di **dalam Cloudflare Account yang sama** (contoh: `Default account (168efe...)`).
  - Mengapa wajib satu Account? Karena **Cloudflare Service Bindings**, akses bersama ke **D1/KV/R2**, dan delegasi **Custom Domain / Zone Routes** bekerja secara native dan aman tanpa melewati internet publik **hanya di dalam satu Cloudflare Account yang sama**.

---

## 2. Arsitektur Binding `vzbuilder`

| Layanan Cloudflare | Nama Binding di Worker | Fungsi |
| :--- | :--- | :--- |
| **Workers** | `vzbuilder` (`cloudflare/worker-builder.ts`) | Menangani 3 portal kanonik (`builder.vz.gay`, `business.vz.gay`, `go-blog.vz.gay`) dan SSR 4 zona wildcard klien |
| **D1 SQLite** | `BUILDER_DB` (`cloudflare/schema.sql`) | Menyimpan tabel `sites`, `blog_posts`, `marketplace_products`, `autopost_jobs`, `autopost_logs`, `abuse_reports` |
| **Workers KV** | `TENANT_ROUTING_KV` | Cache lookup `site:<hostname>` untuk resolusi subdomain wildcard berlatensi rendah |
| **R2 Object Storage** | `BUILDER_MEDIA_R2` | Menyimpan gambar banner, foto produk marketplace, dan aset unggahan pengguna ($0 egress) |
| **Cron Triggers** | `crons = ["*/5 * * * *"]` | Mengeksekusi handler `scheduled()` setiap 5 menit untuk publikasi antrean `autopost_jobs` |

---

## 3. Langkah Step-by-Step Provisioning Resource

Jalankan perintah berikut dari root repository menggunakan Wrangler CLI (pastikan sudah `npx wrangler login` dengan User Profile yang memiliki akses ke Cloudflare Account `vz.gay`):

### A. Lingkungan Staging (Disarankan Pertama)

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

# 4. Deploy Worker vzbuilder
npx wrangler deploy
```

---

## 4. Contoh Penambahan Blok `[env.staging]` di `wrangler.toml`

Anda dapat menambahkan blok staging di bagian bawah `wrangler.toml` tanpa mengganggu rute produksi:

```toml
[env.staging]
name = "vzbuilder-staging"
workers_dev = true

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
npx wrangler deploy --env staging
```

---

## 5. Konfigurasi Webhook Auto-Posting (Sisi Server)

Endpoint webhook `POST /api/autopost/webhook/[siteId]` memverifikasi header `Authorization: Bearer <TOKEN>` menggunakan perbandingan constant-time terhadap `process.env.AUTOPOST_WEBHOOK_SECRET` (atau `env.AUTOPOST_WEBHOOK_SECRET` di Worker).

Contoh pemanggilan internal/CI (GitHub Actions / n8n):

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
