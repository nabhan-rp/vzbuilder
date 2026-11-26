# 04 — Panduan Menambah Layanan Masa Depan (`games.vz.gay` & `myaccount.vz.gay`)

Karena seluruh layanan `vz.gay` diluncurkan secara bertahap (beberapa layanan seperti `games.vz.gay` dan portal akun terpusat `myaccount.vz.gay` belum dibuat), dokumen ini menjadi **standar kontrak integrasi** agar layanan yang sudah berjalan hari ini (`builder.vz.gay`, `desk.vz.gay`, `app.vz.gay`, dll.) dapat langsung terhubung saat layanan baru diluncurkan tanpa perlu rombak kode maupun migrasi database pengguna.

---

## 1. Kunci Identitas Universal: `auth0_sub`

Aturan wajib untuk **semua** layanan `vz.gay` (lama maupun baru):

1. Gunakan klaim **`sub`** dari token ID/Access Auth0 (`accounts.vz.gay`) sebagai `owner_sub` / `user_sub` (Primary/Foreign Key pengguna) di setiap database D1 masing-masing layanan.
2. **Jangan** membuat tabel password sendiri per layanan.
3. Simpan `owner_email` hanya sebagai metadata tampilan/audit (karena email bisa berubah di masa depan, sedangkan `sub` Auth0 bersifat stabil lintas seluruh aplikasi dalam tenant `galbay`).

Dengan pola ini, begitu pengguna login di `builder.vz.gay` hari ini, lalu 6 bulan kemudian membuka `games.vz.gay` atau `myaccount.vz.gay`, identitasnya otomatis dikenali sebagai akun yang sama melalui **Auth0 Silent SSO** di `accounts.vz.gay`.

---

## 2. Step-by-Step Onboarding Layanan Baru (Contoh: `games.vz.gay`)

Saat Anda siap membangun dan merilis **`games.vz.gay`**:

### Langkah 1 — Buat Aplikasi di Auth0 (`accounts.vz.gay`)
1. Masuk ke Auth0 Dashboard tenant `galbay`.
2. Buat aplikasi baru: **VZ Games** (`games.vz.gay`).
3. Daftarkan hanya host kanonik:
   - Allowed Callback URLs: `https://games.vz.gay/`
   - Allowed Logout URLs: `https://games.vz.gay/`
   - Allowed Web Origins: `https://games.vz.gay`
4. Aktifkan connection yang sama dengan layanan `vz.gay` lainnya agar SSO otomatis berjalan mulus.

### Langkah 2 — Deploy di Cloudflare Account yang Sama
1. Pilih runtime sesuai kebutuhan:
   - **Cloudflare Pages** jika statis/ringan (seperti VZ App Hub di `app.vz.gay`).
   - **Cloudflare Workers** jika kompleks (memakai D1, KV, R2, Durable Objects, atau WebSocket/Realtime).
2. Deploy di bawah **Cloudflare Account yang sama** agar dapat langsung memakai **Service Bindings** jika perlu berkomunikasi dengan `vzdesk` (laporan bug/abuse), `vzmail` (notifikasi), atau `vzbuilder` (halaman landing turnamen/profil).

### Langkah 3 — Daftarkan Alias di `vz-wildcard-proxy` (Opsional)
Jika ingin menyediakan alias pendek (misalnya `game.vz.gay` tanpa "s" → `301 https://games.vz.gay`), tambahkan host tersebut di `vz-wildcard-proxy`, bukan di Worker `games.vz.gay`.

### Langkah 4 — Tampilkan di VZ App Hub (`app.vz.gay` / `play.vz.gay`) & Footer
Tambahkan entri `games.vz.gay` ke katalog VZ App Hub (`app.vz.gay`) dan daftar tautan ekosistem di `BrandFooter.tsx` setelah layanan aktif.

---

## 3. Persiapan Integrasi untuk Portal Akun Pusat (`myaccount.vz.gay`)

Karena `myaccount.vz.gay` belum dibangun saat ini, ikuti pola **Graceful Standalone-to-Hub Handoff** berikut di `vzbuilder` dan layanan lainnya:

### A. Hari Ini (Sebelum `myaccount.vz.gay` Ada)
- Setiap layanan (`builder.vz.gay`, `desk.vz.gay`, dll.) tetap menampilkan tombol akun & modal profil ringan sendiri yang terhubung ke Auth0 (`accounts.vz.gay`).
- Tidak ada tautan mati (`404`) menuju `myaccount.vz.gay` di UI publik.

### B. Saat `myaccount.vz.gay` Resmi Aktif Nanti
1. **Aktifkan Variabel Lingkungan Opsional**:
   Tambahkan `NEXT_PUBLIC_ACCOUNT_PORTAL_URL="https://myaccount.vz.gay"` pada `wrangler.toml` / environment setiap layanan.
2. **Aktifkan Tautan "Kelola Akun" di Modal Profil**:
   Saat variabel tersebut terisi, tombol "Kelola Akun vz.gay" muncul di modal profil pengguna dan mengarahkan ke `https://myaccount.vz.gay/?returnTo=<origin>`.
3. **Agregasi Data Lintas Layanan via Service Bindings**:
   Worker `myaccount.vz.gay` tidak perlu mengakses langsung seluruh tabel database layanan lain. Cukup pasang **Service Binding** dari `myaccount` ke `vzbuilder`, `vzdesk`, `vzfiles`, dan `games`:
   ```toml
   # wrangler.toml pada Worker myaccount.vz.gay (masa depan)
   [[services]]
   binding = "VZ_BUILDER"
   service = "vzbuilder"

   [[services]]
   binding = "VZ_DESK"
   service = "vzdesk"

   [[services]]
   binding = "VZ_GAMES"
   service = "vzgames"
   ```
   Setiap layanan cukup mengekspos satu endpoint internal terstandar:
   - `GET https://internal.<service>/internal/account-summary?sub=<auth0_sub>` → mengembalikan ringkasan kuota, jumlah situs/tiket/skor, dan status aktif.
   - `DELETE https://internal.<service>/internal/account-data?sub=<auth0_sub>` → mengeksekusi permintaan penghapusan data lintas layanan secara serentak untuk kepatuhan **UU PDP RI**.

---

## 4. Checklist Integrasi Sebelum Menambahkan Layanan ke Produksi

- [ ] Menggunakan Auth0 tenant `galbay` (`accounts.vz.gay`) dan menyimpan `sub` sebagai kunci pengguna.
- [ ] Dideploy pada **Cloudflare Account yang sama** dengan `vzbuilder`, `vzdesk`, dan `vz-wildcard-proxy`.
- [ ] Tidak ada detail binding, env var server, atau daftar Callback Auth0 yang tampil di UI publik.
- [ ] Mematuhi kebijakan TLD `.gay` (GoDaddy Rights), ccTLD `.li` (SWITCH), serta UU PDP / UU ITE / PSE Komdigi RI.
- [ ] Memiliki dokumentasi internal di folder `/docs` pada repo GitHub privat masing-masing.
