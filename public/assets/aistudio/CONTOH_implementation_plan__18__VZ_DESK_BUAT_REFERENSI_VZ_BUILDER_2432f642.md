# Arsitektur Multi-D1 Modular (22 Database · 220 GB), Isolasi Subdomain & Dekomposisi Monolitik (`vzdesk`)

Mentransformasi **VZ Desk** (`desk.vz.gay` beserta seluruh subdomain aplikasinya di Cloudflare Workers Paid) menjadi arsitektur **22 Database Cloudflare D1 modular** dengan **Auto-DDL tanpa migrasi CLI manual**, serta memisahkan secara tegas identitas UI/UX antara **Portal Hub (`desk.vz.gay`)** dan **Subdomain Aplikasi Independen** (`docs.vz.gay`, `sheets.vz.gay`, `forms.vz.gay`, `cite.vz.gay`, `data.vz.gay`, hingga subdomain baru **`anf.vz.gay`**) ala ekosistem Microsoft 365 / Copilot Cloud, sekaligus memecah kode monolitik ribuan baris menjadi modul-modul terfokus yang ringan di IDE.

## User Review & Critical Decisions

> [!IMPORTANT]
> Seluruh preferensi arsitektur backend dan isolasi UI/UX dari tahap klarifikasi telah dikunci ke dalam rencana ini:

- **Confirmed Decision 1 — Topologi 22 Database D1 Modular (`22 × 10 GB = 220 GB`) + 2 DB Ekosistem**:
  - **1 Master DB (`DESK_DB` / `vz_desk_db`)**: Dipertahankan utuh tanpa merombak data lama; menjadi pusat konfigurasi global, registri shard, moderasi/ban, preferensi pengguna, sekaligus *read-fallback* otomatis bagi dokumen pra-migrasi.
  - **17 Database D1 per Aplikasi Dokumen**: `vz_docs_db`, `vz_sheets_db`, `vz_presentations_db`, `vz_forms_db`, `vz_diary_db`, `vz_press_db`, `vz_flowcharts_db`, `vz_draw_db`, `vz_craft_db`, `vz_design_db`, `vz_motion_db`, `vz_math_db`, `vz_ekonometrics_db`, `vz_metrics_db`, `vz_chat_db`, `vz_groups_db`, dan `vz_contacts_db`.
  - **4 Database D1 Layanan Khusus**:
    1. **`vz_cite_db` (`DB_CITE`)**: Khusus manajemen referensi & sitasi `cite.vz.gay`.
    2. **`vz_pub_db` (`DB_PUB`)**: Khusus direktori publikasi UGC terindeks SEO di `view.vz.gay` & `pub.vz.gay`.
    3. **`vz_anf_db` (`DB_ANF`)**: Khusus brankas internal `.anf` (`anf.vz.gay`) dan mesin *Copy-on-Write (CoW)* serta log audit/ekspor.
    4. **`vz_data_db` (`DB_DATA`)**: Khusus manajemen berkas R2, font kustom, aset gambar, dan *shared buckets* di `data.vz.gay`.
- **Confirmed Decision 2 — Zero-CLI Auto-DDL & Auto-Fallback ke Master DB**:
  - Tidak perlu menjalankan `npx wrangler d1 execute` atau migrasi manual via GUI Cloudflare Dashboard. Worker secara otomatis menjalankan `CREATE TABLE IF NOT EXISTS` dan indeks yang sesuai pada saat pertama kali mengakses masing-masing binding D1 per isolate, disertai *read-fallback* transparan ke `DESK_DB` (Master) apabila data lama masih berada di Master DB.
- **Confirmed Decision 3 — Isolasi Penuh Per Subdomain + Scoped Trash & Shared + Subdomain Baru `anf.vz.gay`**:
  - **Portal Hub (`desk.vz.gay`)**: Mempertahankan seluruh sidebar lengkap 17+ aplikasi, sinkronisasi ekosistem, dan Tempat Sampah gabungan seperti semula.
  - **Subdomain Khusus (`sheets.vz.gay`, `docs.vz.gay`, `anf.vz.gay`, dll.)**: Menyembunyikan file dan navigasi 16 aplikasi lain; mengganti daftar aplikasi di sidebar dengan **Tools Khusus Aplikasi** masing-masing, tetap mempertahankan tombol kembali ke Hub (`← Kembali ke Hub desk.vz.gay`), serta memfilter menu **Dibagikan ke Saya** dan **Tempat Sampah** agar **hanya menampilkan berkas dari aplikasi aktif tersebut** lengkap dengan banner keterangan (*disclaimer*) yang jelas.

---

## 1. Overview & Core Concept

- **What It Does**: Mengubah arsitektur VZ Desk dari satu database D1 terpusat dan satu file UI raksasa menjadi platform multi-database (`22 D1 bindings`) dan multi-modul yang mengisolasi pengalaman tiap subdomain aplikasi layaknya Microsoft Forms, Word Online, atau Excel Online yang terpisah dari portal utama Microsoft 365.
- **Target Audience / Persona**:
  - **Pengguna Akhir**: Mendapatkan workspace aplikasi yang bersih dan fokus saat membuka subdomain spesifik (misal `forms.vz.gay` atau `sheets.vz.gay`) tanpa terdistraksi oleh 16 jenis file lain, serta memiliki subdomain khusus `anf.vz.gay` untuk brankas `.anf` internal VZ Desk (terpisah dari `vault.vz.gay` di luar ekosistem VZ Desk).
  - **Developer / Maintainer**: Bebas dari bottleneck file tunggal 4.000–8.000 baris di IDE dan bebas dari kewajiban migrasi skema D1 manual setiap kali menambah atau memperbarui tabel layanan.
- **Key Value**:
  - **Skalabilitas 220 GB & Isolasi Beban I/O**: Lonjakan respons formulir di `vz_forms_db` atau pesan real-time di `vz_chat_db` tidak pernah membebani query dokumen di `vz_docs_db` atau indeks publikasi di `vz_pub_db`.
  - **Zero-Maintenance Schema Bootstrap**: Skema tiap DB diinisialisasi otomatis di edge pada akses pertama.
  - **Pemisahan Identitas Hub vs. Aplikasi**: `desk.vz.gay` berfungsi sebagai Hub komando seluruh ekosistem, sedangkan setiap subdomain menjadi aplikasi mandiri dengan *Contextual Toolset* di sidebar-nya.

---

## 2. User Experience & Visual Design

- **Key User Flows**:
  1. **Alur Portal Hub (`desk.vz.gay`)**:
     - Pengguna membuka `desk.vz.gay` → melihat seluruh navigasi 17+ aplikasi di sidebar, semua jenis berkas di daftar utama, *Shared Buckets*, *Recycle Bin* terpadu (dokumen seluruh aplikasi + aset + font), serta jembatan ekosistem VZ Mail/Links/Files.
  2. **Alur Subdomain Aplikasi Terisolasi (misal `sheets.vz.gay`, `docs.vz.gay`, `forms.vz.gay`)**:
     - Pengguna membuka `sheets.vz.gay` → daftar berkas, pencarian, dan galeri templat secara ketat hanya menampilkan berkas **VZ Sheets**.
     - Di sidebar samping, daftar 16 aplikasi lainnya disembunyikan dan digantikan oleh panel **Alat Khusus VZ Sheets** (misal: *Insert Fungsi Cepat SUM/VLOOKUP/NPV*, *Impor/Ekspor CSV & XLSX*, *Format Angka & Tabel Pivot*, *Statistik Sel*).
     - Di bagian atas sidebar tetap tersedia tautan jelas **`← Kembali ke Hub (desk.vz.gay)`**.
  3. **Alur Tempat Sampah & Berbagi Terfilter per Subdomain (*Scoped Recycle Bin & Shared With Me*)**:
     - Saat pengguna berada di `docs.vz.gay` dan membuka menu **Tempat Sampah** atau **Dibagikan ke Saya** di sidebar, sistem hanya menampilkan berkas **VZ Docs** yang dihapus atau dibagikan.
     - Jika ada banyak berkas VZ Sheets di tempat sampah tetapi tidak ada berkas VZ Docs, tampilan Tempat Sampah di `docs.vz.gay` akan berstatus kosong dengan banner informasi tegas: *"Tempat Sampah ini hanya menampilkan berkas VZ Docs yang dihapus. Untuk melihat dan memulihkan berkas dari aplikasi lain, buka Tempat Sampah Terpadu di Hub desk.vz.gay."*
  4. **Alur Subdomain Baru `anf.vz.gay` (Brankas `.anf` Internal VZ Desk)**:
     - Pengguna membuka `anf.vz.gay` → langsung masuk ke ruang kerja **Brankas `.anf` Internal VZ Desk** (terpisah dari `vault.vz.gay` eksternal) dengan sidebar khusus pengelolaan kunci PBKDF2-SHA256 + AES-256-GCM, slot cadangan cloud `.anf`, pemulihan paket terenkripsi, dan log audit CoW `.anf`.
- **Visual Identity & Theme**:
  - *Aesthetic Direction*: Mengikuti pedoman SaaS & Dashboard tingkat lanjut — tata letak sidebar 260px yang tegas, permukaan *single-elevation* dengan garis batas 1px (`border-slate-200 dark:border-[#232732]`), dan identitas aksen per aplikasi yang jelas di header subdomain.
  - *Color Palette & Mood*: Kanvas netral 60-30-10 (`#FAFAFA` / `#FFFFFF` pada mode terang dan `#0E1117` / `#13161C` pada mode gelap) dengan warna aksen per aplikasi (misal zamrud untuk VZ Sheets, biru kobalt untuk VZ Docs, ungu nila untuk VZ Forms, amber/emas untuk VZ ANF Vault).
  - *Typography & Hierarchy*: Pasangan huruf *display* dan *body* yang tajam (`Plus Jakarta Sans` / `DM Sans`) serta angka tabular monospace (`JetBrains Mono` / `tabular-nums`) untuk penghitung dokumen, ukuran byte, kuota D1, dan metrik rumus.
  - *Zero-Pill & Anti-Slop Discipline*: Metadata dokumen (ukuran, tanggal ubah, pemilik, versi) ditampilkan sebagai teks bersih dengan pemisah `·` tanpa pembungkus kapsul berlebihan.
- **Interactive Feedback & Motion**:
  - Transisi antar-tab sidebar dan pemfilteran instan ($\le 150\text{ms}$), status kosong (*empty state*) kontekstual per aplikasi lengkap dengan keterangan cakupan subdomain dan tombol aksi cepat menuju Hub bila pengguna ingin melihat seluruh jenis berkas.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1 — 22 Database D1 Modular dengan Router Berbasis Layanan**
  - *Chosen Approach*: Menetapkan 1 database D1 per jenis dokumen (`17 DB`), ditambah 4 database layanan khusus (`DB_CITE`, `DB_PUB`, `DB_ANF`, `DB_DATA`), dan menjadikan `DESK_DB` (`vz_desk_db`) sebagai Master DB.
  - *Why*: Memberikan ruang kapasitas hingga **220 GB** di Cloudflare Workers Paid, mengisolasi kegagalan atau lonjakan penulisan pada satu layanan, dan menjaga struktur tabel tiap layanan tetap ramping.
  - *Alternatives Considered*: Menyimpan 17 aplikasi dalam 1 database tunggal `vz_desk_db` — sulit diskalakan saat log CoW, respons formulir, dan riwayat chat tumbuh besar.
- **Decision 2 — In-Worker Auto-DDL Bootstrapper + Read-Fallback ke Master DB**
  - *Chosen Approach*: Menyediakan modul `D1AutoMigrator` di dalam Worker yang menyimpan status inisialisasi per binding di memori isolate (`Set<string>`) dan mengeksekusi DDL `CREATE TABLE IF NOT EXISTS` secara otomatis sebelum query berjalan, serta membaca dari `DESK_DB` sebagai cadangan apabila dokumen lama belum dipindahkan ke DB layanan.
  - *Why*: Memenuhi syarat tanpa migrasi manual via CLI `npx wrangler` maupun GUI web Cloudflare, sekaligus menjamin 0 kehilangan data lama yang sudah ada di `vz_desk_db`.
- **Decision 3 — Dekomposisi Kode Monolitik Menjadi Modul Per Domain & Per Aplikasi**
  - *Chosen Approach*: Memecah logika `App.tsx` dan `worker-desk.ts` ke dalam modul-modul terpisah berdasarkan tanggung jawab: *D1 Service Router & Auto-Migrator*, *Subdomain Sidebar Tool Registry*, *Scoped Workspace Controller*, dan *Modal Orchestrator*.
  - *Why*: Mencegah adanya satu file raksasa 4.000+ baris yang memberatkan TypeScript language server dan IDE saat pengembangan di masa mendatang.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### Multi-D1 (22 Databases) & Subdomain Isolation Architecture Diagram

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                       Ekosistem Subdomain VZ Desk pada Zone vz.gay                     │
│  • Hub Terpadu : desk.vz.gay (Menampilkan seluruh 17+ aplikasi, semua file & trash)    │
│  • 17 Subdomain: docs · sheets · presentations · forms · diary · press · flowcharts    │
│                  draw · craft · design · motion · math · ekonometrics · metrics        │
│                  chat · groups · contacts (.vz.gay)                                    │
│  • 4 Layanan   : cite.vz.gay · data.vz.gay · view.vz.gay/pub.vz.gay · anf.vz.gay       │
└───────────────────┬────────────────────────────────────────────────┬───────────────────┘
                    │                                                │
                    ▼                                                ▼
┌───────────────────────────────────────────┐    ┌───────────────────────────────────────┐
│   Mode Portal Hub (desk.vz.gay)           │    │  Mode Subdomain Aplikasi Terisolasi   │
│  • Sidebar Hub Lengkap (17 App Accordion) │    │  • Hanya File & Templat Aplikasi Itu  │
│  • Semua File, Shared & Trash Gabungan    │    │  • Sidebar Tools Khusus Aplikasi Itu  │
│  • Jembatan Ekosistem Mail / Links / File │    │  • Trash & Shared Terfilter + Banner  │
└───────────────────┬───────────────────────┘    │  • Tombol "← Kembali ke Hub"          │
                    │                            └───────────────────┬───────────────────┘
                    └───────────────────────┬────────────────────────┘
                                            ▼
┌────────────────────────────────────────────────────────────────────────────────────────┐
│            Modular Cloudflare Worker ("vzdesk") — Zero-CLI Auto-DDL Router             │
│  • D1AutoMigrator: Idempotent CREATE TABLE IF NOT EXISTS per binding saat runtime      │
│  • D1ServiceRouter: Dispatch berdasarkan doc.type / subdomain + Fallback baca Master   │
└──┬────────────────────────┬────────────────────────┬────────────────────────┬──────────┘
   │                        │                        │                        │
   ▼                        ▼                        ▼                        ▼
┌──────────────────────┐ ┌──────────────────────┐ ┌──────────────────────┐ ┌─────────────┐
│  Master DB (10 GB)   │ │ 17 App D1 DBs (170GB)│ │ 4 Service D1 (40 GB) │ │ Ekosistem   │
│  DESK_DB (vz_desk_db)│ │ DB_DOCS..DB_CONTACTS │ │ • DB_CITE (vz_cite)  │ │ • LINKS_DB  │
│  • global_config     │ │ • documents (scoped) │ │ • DB_PUB  (vz_pub)   │ │ • FILES_DB  │
│  • db_shards registry│ │ • document_acl_*     │ │ • DB_ANF  (vz_anf)   │ │ • DESK_R2   │
│  • platform_bans     │ │ • document_revisions │ │ • DB_DATA (vz_data)  │ │ • DESK_KV   │
│  • user_blocks       │ │ • payload_chunks     │ │   (Auto-bootstrapped)│ │ • DeskRoomDO│
│  • Legacy Fallback   │ │ • form_responses/chat│ │                      │ │             │
└──────────────────────┘ └──────────────────────┘ └──────────────────────┘ └─────────────┘
```

### Pembagian 22 Binding Database D1 & Auto-DDL Schema
1. **Master DB (`DESK_DB` → `vz_desk_db`)**:
   - Menyimpan `global_config`, `db_shards` (status keaktifan dan statistik ke-22 DB), `platform_bans`, `user_blocks`, `user_form_preferences`, serta tabel lama sebagai *read-fallback* otomatis.
2. **17 Per-App Document Databases (`DB_DOCS` s/d `DB_CONTACTS` → `vz_<app>_db`)**:
   - Masing-masing diinisialisasi otomatis oleh `D1AutoMigrator` dengan tabel `documents`, `document_acl_emails`, `document_acl_groups`, `document_revisions`, dan `document_payload_chunks`.
   - Khusus `DB_FORMS` otomatis menyertakan tabel `form_responses` & `user_form_preferences`; khusus `DB_CHAT` otomatis menyertakan tabel `chat_message_events`.
3. **4 Dedicated Service Databases**:
   - **`DB_CITE` (`vz_cite_db`)**: Menyimpan koleksi sitasi, pustaka referensi (`cite_libraries`, `cite_items`), dan riwayat impor RIS/BibTeX/Mendeley.
   - **`DB_PUB` (`vz_pub_db`)**: Menyimpan indeks publikasi UGC (`document_publications`), komentar publik, dan metrik pembacaan `view.vz.gay` & `pub.vz.gay`.
   - **`DB_ANF` (`vz_anf_db`)**: Menyimpan metadata slot cadangan `.anf` cloud (`anf_cloud_backups`), registri entitas CoW (`log_masters`, `cow_master_blobs`, `cow_revision_deltas`), dan log audit/ekspor (`unified_audit_logs`) untuk subdomain `anf.vz.gay`.
   - **`DB_DATA` (`vz_data_db`)**: Menyimpan indeks objek R2 (`workspace_r2_objects` untuk `/assets` dan `/fonts`) serta *shared buckets* untuk subdomain `data.vz.gay`.

### Interactive Component & State Mapping (Per-Subdomain Isolation & Scoped Views)
- **Subdomain Context Resolver (`resolveHostContext`)**:
  - Mengenali `anf.vz.gay` sebagai mode khusus `'anf'` (selain `'hub'`, `'app'`, `'cite'`, `'data'`, `'ugc'`, `'unlisted'`).
- **App-Specific Contextual Sidebar (`AppDedicatedSidebarTools`)**:
  - Ketika pengguna berada di mode `'app'`, `'cite'`, `'data'`, atau `'anf'`, sidebar menyembunyikan accordion 17 aplikasi dan merender panel *Quick Tools & Inspector* spesifik layanan tersebut (misal: alat rumus & CSV di Sheets, alat profil dokumen & sitasi di Docs, alat kuis & batas waktu di Forms, alat kanvas & layer di Design/Draw/Craft, alat enkripsi AES-256-GCM & CoW di ANF) yang terhubung langsung ke aksi editor/workspace.
- **Scoped File List, Shared With Me & Recycle Bin**:
  - Pada subdomain aplikasi (`hostContext.mode === 'app'`), daftar utama, *Dibagikan ke Saya*, dan *Tempat Sampah* memfilter dokumen secara ketat dengan `doc.type === hostContext.appType` (dan menyembunyikan tab Aset Gambar / Font Kustom di Tempat Sampah kecuali relevan atau berada di Hub/`data.vz.gay`), disertai banner informasi kontekstual dan tombol pintas untuk membuka Tempat Sampah Terpadu di `desk.vz.gay`.

### Keamanan & Perlindungan Data
- Seluruh query pada ke-22 database D1 menggunakan *prepared statements* berparameter (`?.bind(...)`) untuk mencegah injeksi SQL, uključujući pada modul *Auto-DDL* yang hanya mengeksekusi definisi skema statis internal.
- Autentikasi token Bearer Auth0 SSO (`accounts.vz.gay`) dan pemeriksaan kepemilikan dokumen/ACL tetap ditegakkan di sisi server sebelum membaca atau memutasi shard D1 mana pun, serta sebelum mengakses cadangan terenkripsi `.anf` di `anf.vz.gay`.
