# Laporan Audit Red Team / Blue Team & Kontrak Kompatibilitas Tahap 3: `nurdb` (`vznurdb` + `vznurdb-engine`) ↔ `vzbuilder`

> **Siap Copy-Paste ke Agen AI Studio `nurdb` (`github.com/nabhan-rp/nurdb`)**
> Laporan ini disusun berdasarkan pembacaan langsung kode sumber `github.com/nabhan-rp/nurdb` (`wrangler.toml`, `engine/wrangler.toml`, `engine/src/index.ts`, `engine/src/vault-do.ts`) dan diselaraskan dengan arsitektur **5 Workers `vzbuilder`** (`vzbuilder`, `vzbuilder-engine-studio`, `vzbuilder-engine-blog`, `vzbuilder-engine-business`, `vzbuilder-media`).

---

## Ringkasan Eksekutif

Secara arsitektur dasar, pemisahan `vznurdb` (Control Plane di `nurdb.vz.gay`) dan `vznurdb-engine` (Data Plane Durable Object `NurVaultDO` di `*.nurdb.tech`) sudah **sangat tepat dan cocok** untuk menjadi fondasi **Tahap 3 `vzbuilder`** (fitur database per-situs bagi klien/merchant/end-user tanpa perlu Cloudflare D1 API Token maupun provisioning D1 baru per situs).

Namun sebelum `vzbuilder` dihubungkan ke `vznurdb` lewat Service Binding di Tahap 3, audit Red Team / Blue Team menemukan **2 celah Kritis (P0)**, **1 celah Tinggi (P1)**, **2 temuan Menengah (P2)**, serta **1 kontrak integrasi internal** yang perlu dibereskan langsung di repo `nurdb`.

---

## Bagian 1 — Temuan Audit Red Team & Perbaikan Blue Team (`nabhan-rp/nurdb`)

### 1. [CRITICAL / P0] Bypass Revokasi Token, Account Hold, dan Tombstone di `vznurdb-engine`

- **Lokasi**:
  - `engine/wrangler.toml` (binding `NURDB_TOKEN_KV` dengan `id = "23c684b60d840848bedff15bdec44bc"` masih dalam keadaan **dikomentari / nonaktif**, padahal di `wrangler.toml` root sudah aktif).
  - `engine/src/index.ts` (sekitar baris 100–121 dan 150–158).
- **Skenario Serangan (Red Team)**:
  1. Admin atau pemilik akun mencabut API key (`revoked:<jti>`), menahan akun (`hold:<nurdb_uuid>`), atau menghapus akun (`tombstone:<nurdb_uuid>`) melalui `nurdb.vz.gay` (`vznurdb`).
  2. Status tersebut ditulis ke KV `NURDB_TOKEN_KV`.
  3. Saat penyerang tetap memakai token lama ke endpoint publik `*.nurdb.tech`, `env.NURDB_TOKEN_KV` bernilai `undefined` di `vznurdb-engine`, sehingga seluruh pengecekan `tombstone:*`, `hold:*`, dan `revoked:*` **dilewati diam-diam (fail-open)**. Token yang sudah dicabut dan akun yang sudah diblokir/dihapus tetap bisa membaca & mengubah data Vault.
- **Perbaikan Wajib (Blue Team)**:
  1. Aktifkan (uncomment) binding `[[kv_namespaces]] binding = "NURDB_TOKEN_KV"` di `engine/wrangler.toml` dengan ID yang sama (`23c684b60d840848bedff15bdec44bc`).
  2. Ubah perilaku di `engine/src/index.ts` menjadi **fail-closed** di produksi: jika `env.NURDB_TOKEN_KV` tidak terpasang, kembalikan `503 Service Unavailable` untuk semua request ber-token (jangan lanjutkan eksekusi).

---

### 2. [CRITICAL / P0] Blast Radius Secret Gabungan & Eksposur Header Internal di Jalur Publik

- **Lokasi**:
  - `engine/src/index.ts` (sekitar baris 34, 85–97, dan 133).
  - `wrangler.toml` root (fallback `SESSION_SECRET` ke `INTERNAL_RPC_SECRET`).
- **Skenario Serangan (Red Team)**:
  1. **Satu Secret untuk Semua Fungsi**: `engine/src/index.ts` baris 133 memakai `const signingSecret = env.NURDB_TOKEN_SIGNING_SECRET || env.INTERNAL_RPC_SECRET;`, dan Control Plane juga menjatuhkan `SESSION_SECRET` ke `INTERNAL_RPC_SECRET`. Artinya jika satu layanan lain di ekosistem VZ yang memegang `INTERNAL_RPC_SECRET` bocor, penyerang dapat memalsukan token `nur_sec_` untuk **semua Vault milik semua pengguna** sekaligus memalsukan cookie sesi admin `nurdb.vz.gay`.
  2. **Header Internal Diterima di Internet Publik**: `engine/src/index.ts` baris 85–97 menerima `X-NurDB-Internal-Secret` langsung pada traffic HTTPS publik `*.nurdb.tech/*`, dan baris 34 langsung melakukan rewrite `/v1/<vaultId>/...` bahkan pada request publik. Ini memperluas permukaan serangan brute-force/replay dan membuka peluang cross-tenant routing jika header terinjeksi oleh proxy pihak ketiga.
- **Perbaikan Wajib (Blue Team)**:
  1. **Pisahkan 3 Secret secara ketat** (hapus semua fallback lintas-fungsi):
     - `NURDB_TOKEN_SIGNING_SECRET`: khusus sign & verify token Data Plane (`nur_pub_` / `nur_sec_`). Jika kosong di produksi, **fail-closed `503`**.
     - `NURDB_SESSION_SECRET`: khusus cookie sesi Control Plane `nurdb.vz.gay`.
     - `INTERNAL_RPC_SECRET`: khusus autentikasi RPC antar-Worker lewat Service Binding.
  2. **Isolasi Jalur `/internal/*` dan Rewrite `/v1/<vaultId>`**:
     - Tolak (`403 Forbidden`) semua request ke `/internal/*` atau header `X-NurDB-Internal-Secret` apabila datang dari host publik `*.nurdb.tech` (atau memiliki `CF-Connecting-IP` dari internet publik).
     - Hanya terima RPC internal pada hostname internal Service Binding khusus (mis. `https://internal.nurdb.vz.gay/...`) dengan verifikasi constant-time (`crypto.subtle.timingSafeEqual` / HMAC digest compare).

---

### 3. [HIGH / P1] Bypass Batas Paginasi (`?limit=-1`) & Risiko DoS RAM 128 MB pada `NurVaultDO`

- **Lokasi**: `engine/src/vault-do.ts` (`GET /v1/tables/:table`, `POST /v1/tables/:table`, `loadVault()`).
- **Skenario Serangan (Red Team)**:
  1. **Pagination Limit Bypass**: Kode memakai `Math.min(Number(url.searchParams.get('limit') || max), max)`. Ketika klien mengirim `?limit=-1`, hasil `Math.min(-1, max)` adalah `-1`. Selanjutnya `table.rows.slice(0, -1)` **melewati batas `maxRowsPerQuery`** dan membuang seluruh isi tabel (kecuali 1 baris terakhir) dalam satu respons. Nilai `?limit=NaN` atau negatif lain juga tidak ter-clamp aman.
  2. **Unbounded Payload & Storage Abuse**: `POST /v1/tables/:table` langsung menjalankan `table.rows.unshift(payload)` tanpa batas ukuran body JSON, tanpa validasi tipe/skema kolom, dan tanpa kuota jumlah baris/byte per Vault.
  3. **Full-Vault Hydration di Memori DO**: `loadVault()` membaca **seluruh tabel dan seluruh baris** Vault ke memori JS Durable Object pada setiap request, lalu menserialisasi ulang seluruh state saat write. Begitu situs klien `vzbuilder` menyimpan beberapa ribu pesanan, log komentar, atau katalog produk, DO akan menabrak batas **128 MB RAM** (OOM crash) dan mengalami write-amplification tinggi.
- **Perbaikan Wajib (Blue Team)**:
  1. **Clamp Ketat `limit` dan `offset`**:
     ```ts
     const rawLimit = Number(url.searchParams.get('limit'));
     const limit = Number.isFinite(rawLimit)
       ? Math.max(1, Math.min(Math.floor(rawLimit), maxRowsPerQuery))
       : maxRowsPerQuery;
     const rawOffset = Number(url.searchParams.get('offset'));
     const offset = Number.isFinite(rawOffset) ? Math.max(0, Math.floor(rawOffset)) : 0;
     ```
  2. **Batas Ukuran Body & Kuota Per-Vault**:
     - Tolak payload `> 64 KB` per row (`413 Payload Too Large`), batasi kedalaman JSON, dan terapkan kuota total baris/ukuran per paket Vault (mis. Free: 10.000 baris / 25 MB, Pro: 100.000 baris / 250 MB).
  3. **Query Langsung ke SQLite DO (`ctx.storage.sql`)**:
     - Ganti pola `loadVault()` penuh menjadi query terindeks per tabel (`SELECT id, data, created_at, updated_at FROM _nur_rows WHERE table_name = ? ORDER BY created_at DESC LIMIT ? OFFSET ?`), dengan `INSERT` / `UPDATE` / `DELETE` per baris agar RAM DO tetap konstan (< 5 MB) walau tabel berisi ratusan ribu baris.

---

### 4. [MEDIUM / P2] Autentikasi WebSocket Browser & Refleksi `CORS Origin` Tanpa Allowlist

- **Lokasi**: `engine/src/index.ts` (sekitar baris 45–55 untuk `buildCorsHeaders`, dan baris 124–131 untuk WebSocket upgrade).
- **Temuan**:
  1. **Browser Tidak Bisa Mengirim Header `Authorization` pada `new WebSocket()`**: Saat ini upgrade WebSocket di `vznurdb-engine` mewajibkan header `Authorization: Bearer ...`. Browser standar tidak mendukung custom header pada constructor `WebSocket`, sehingga situs klien `vzbuilder` (toko online realtime stok, komentar live, polling) tidak akan bisa memakai realtime WebSocket `nurdb` langsung dari frontend.
  2. **CORS Origin Reflection**: `buildCorsHeaders(origin)` memantulkan sembarang header `Origin` yang dikirim pemanggil tanpa memeriksa daftar `allowedOrigins` milik Vault dan tanpa header `Vary: Origin`. Jika ada klien memakai token `nur_pub_` pada situs publik, domain asing mana pun dapat ikut memanggil API Vault tersebut lintas-origin.
- **Perbaikan Wajib (Blue Team)**:
  1. **WebSocket Single-Use Short-Lived Ticket**:
     - Tambahkan `POST /v1/ws-ticket` (terautentikasi `Authorization: Bearer ...`) yang mengembalikan tiket acak sekali pakai ber-TTL **30 detik** (disimpan di memory/alarm DO atau KV).
     - Saat upgrade WebSocket dari browser, izinkan `Sec-WebSocket-Protocol: nurdb-ticket.<ticket>` (hindari menaruh token permanen di query string URL agar tidak bocor di log/history).
  2. **Per-Vault `allowedOrigins` + `Vary: Origin`**:
     - Simpan array `allowedOrigins` di metadata Vault (diisi otomatis oleh `vzbuilder` sesuai hostname situs klien, mis. `https://tokoku.jajanan.online` + Custom Domain aktif).
     - Hanya pantulkan `Access-Control-Allow-Origin` jika `Origin` cocok dengan allowlist (atau `*` khusus jika pemilik secara eksplisit memilih mode publik terbuka), dan selalu kirim `Vary: Origin`.

---

### 5. [HOUSEKEEPING] Verifikasi Binding `NURDB_ENGINE` di Root `wrangler.toml`

- **Lokasi**: `wrangler.toml` root (`# [[services]] binding = "NURDB_ENGINE" service = "vznurdb-engine"` masih dikomentari).
- **Catatan**: Pastikan apakah Control Plane `vznurdb` cukup memakai cross-script Durable Object binding `NUR_VAULT` saja, atau perlu mengaktifkan `NURDB_ENGINE` untuk health-check / force-disconnect WS / purge cache. Dokumentasikan dengan jelas agar tidak membingungkan saat deploy CI/CD.

---

## Bagian 2 — Kontrak Kompatibilitas Tahap 3: Integrasi `vzbuilder` ↔ `vznurdb`

Di sisi `vzbuilder` (Tahap 2 yang baru selesai dibangun), slot Service Binding berikut sudah disiapkan di `wrangler.toml` dan `cloudflare/worker-builder.ts`:

```toml
# [[services]]
# binding = "VZNURDB"
# service = "vznurdb"
```

Agar Tahap 3 (`vzbuilder` menambahkan fitur **"Database Situs"** langsung dari Studio/Business/Go-Blog ke `nurdb.vz.gay`) berjalan mulus **tanpa login ulang, tanpa API key manual dari user, dan tanpa Cloudflare D1 token**, mohon sediakan endpoint internal Service Binding berikut di `vznurdb`:

### Header Autentikasi & Identitas Wajib (Standar Ekosistem Akun VZ)

Semua request dari `vzbuilder` ke `VZNURDB` akan dikirim ke hostname internal (`https://internal.nurdb.vz.gay/...`) dengan header:

| Header | Contoh Nilai | Kegunaan |
| :--- | :--- | :--- |
| `X-VZ-Internal-Secret` | `<INTERNAL_RPC_SECRET>` | Autentikasi antar-Worker (wajib verifikasi constant-time) |
| `X-VZ-Source-Service` | `vzbuilder` | Identifikasi pemanggil dalam allowlist ekosistem |
| `X-VZ-User-Sub` | `<oidc_sub>` | Identitas kanonik Akun VZ pemilik situs |
| `X-VZ-Legacy-Sub` | `<legacy_sub>` (opsional) | Kompatibilitas akun lama selama transisi |
| `X-VZ-User-Email` | `user@example.com` | Email akun (normalisasi lowercase) |
| `X-VZ-Mail` | `user@vz.mail` (opsional) | Identitas mail internal VZ |

### Endpoint Internal yang Dibutuhkan (`vznurdb`)

1. **`POST /internal/v1/ecosystem/vaults/provision`**
   - **Body**:
     ```json
     {
       "siteId": "site_xxx",
       "siteSlug": "toko-kopi",
       "service": "business",
       "allowedOrigins": ["https://toko-kopi.jajanan.online"],
       "template": "ecommerce-basic"
     }
     ```
   - **Perilaku**:
     - Idempoten berdasarkan `(ownerSub, siteId)` — jika Vault untuk `siteId` sudah ada, kembalikan metadata yang sudah ada tanpa membuat duplikat.
     - Otomatis inisialisasi tabel awal sesuai `template` (`blank`, `blog-comments`, `contact-forms`, `ecommerce-basic`).
     - Kembalikan `vaultId`, `endpointUrl` (`https://<vault-slug>.nurdb.tech`), `publicToken` (`nur_pub_...` ber-scope baca/tulis tabel publik terbatas), dan `serverToken` (`nur_sec_...` disimpan terenkripsi hanya di sisi server `vzbuilder`).

2. **`GET /internal/v1/ecosystem/vaults?siteId=<siteId>`**
   - Mengembalikan ringkasan Vault milik user (status aktif/hold, jumlah tabel, perkiraan baris/kuota, daftar `allowedOrigins`, tanpa membocorkan token mentah kecuali saat rotasi).

3. **`PATCH /internal/v1/ecosystem/vaults/:vaultId/origins`**
   - Dipanggil otomatis oleh `vzbuilder` setiap kali user menambah/menghapus **Custom Domain** pada situsnya, agar `allowedOrigins` CORS pada Vault selalu sinkron.

4. **`POST /internal/v1/ecosystem/vaults/:vaultId/tokens/rotate`**
   - Mencabut `jti` token lama di `NURDB_TOKEN_KV` dan menerbitkan pasangan token baru (`nur_pub_` / `nur_sec_`) saat user menekan "Putar Ulang Kunci Database" di dashboard `vzbuilder`.

5. **`DELETE /internal/v1/ecosystem/vaults/:vaultId`**
   - Dipanggil saat situs klien dihapus permanen dari Recycle Bin `vzbuilder` (Cron 30 hari): mencabut semua token di `NURDB_TOKEN_KV` dan menjadwalkan pembersihan storage DO.

---

## Ringkasan Prioritas Pengerjaan di Repo `nurdb`

1. **Segera (P0 — Sebelum Traffic Produksi Naik)**:
   - Aktifkan `NURDB_TOKEN_KV` di `engine/wrangler.toml` + fail-closed `503`.
   - Pisahkan `NURDB_TOKEN_SIGNING_SECRET`, `NURDB_SESSION_SECRET`, dan `INTERNAL_RPC_SECRET`.
   - Blokir header `X-NurDB-Internal-Secret` & rewrite `/v1/<vaultId>` di host publik `*.nurdb.tech`.
2. **Berikutnya (P1 — Sebelum Tahap 3 `vzbuilder`)**:
   - Perbaiki clamp `?limit=` & `?offset=` di `vault-do.ts` (tutup bypass `?limit=-1`).
   - Tambahkan batas ukuran body (`64 KB`) & kuota per-Vault, serta migrasikan query tabel dari `loadVault()` penuh ke SQLite DO terindeks.
3. **Persiapan Tahap 3 (P2 — Integrasi `vzbuilder`)**:
   - Tambahkan `POST /v1/ws-ticket` + `Sec-WebSocket-Protocol` dan per-Vault `allowedOrigins` + `Vary: Origin`.
   - Implementasikan 5 endpoint `/internal/v1/ecosystem/vaults*` di atas.
