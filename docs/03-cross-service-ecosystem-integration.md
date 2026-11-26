# 03 — Integrasi Lintas Layanan & Cross-Worker (`vz.gay`)

Dokumen ini menjelaskan cara menghubungkan seluruh layanan di bawah ekosistem **`vz.gay`** secara aman ketika berjalan pada **Cloudflare Account yang sama** (di bawah User Profile login Cloudflare yang sama) dan memakai **Auth0 SSO** terpadu.

---

## 1. Peta Layanan Ekosistem `vz.gay`

| Layanan | Host Kanonik | Runtime Cloudflare | Status |
| :--- | :--- | :--- | :--- |
| **Portal Utama** | `vz.gay` / `www.vz.gay` | Workers / Pages | Aktif |
| **VZ App Hub** | `app.vz.gay` / `play.vz.gay` | Cloudflare Pages (`*.pages.dev`) | Aktif |
| **VZ Builder 3-in-1** | `builder.vz.gay`, `business.vz.gay`, `go-blog.vz.gay` | Cloudflare Workers (`vzbuilder`) + D1/KV/R2/Cron | Staging / Dev |
| **VZ Desk** | `desk.vz.gay` | Cloudflare Workers (`vzdesk`) + D1/KV/R2 | Staging / Dev |
| **VZ Mail** | `mail.vz.gay` | Cloudflare Workers (`vzmail`) | Aktif |
| **VZ Files** | `files.vz.gay` | Cloudflare Workers (`vzfiles`) | Aktif |
| **VZ Links** | `links.vz.gay` | Cloudflare Workers | Aktif |
| **Wildcard & Alias Proxy** | Alias (`goblog.vz.gay`, `blog.vz.gay`, `kaca.blog`, dst.) | Cloudflare Workers (`vz-wildcard-proxy`) | Aktif |
| **Auth0 Custom Domain** | `accounts.vz.gay` | Auth0 Tenant `galbay` | Aktif |
| **VZ Games** *(Mendatang)* | `games.vz.gay` | Cloudflare Workers / Pages | Direncanakan |
| **Portal Akun Pusat** *(Mendatang)* | `myaccount.vz.gay` | Cloudflare Workers | Direncanakan |

---

## 2. Komunikasi Cross-Worker yang Aman: Cloudflare Service Bindings

Karena seluruh Worker (`vzbuilder`, `vzdesk`, `vzmail`, `vzfiles`, `vz-wildcard-proxy`) berada pada **Cloudflare Account yang sama**, **jangan** memanggil endpoint internal antar-Worker melalui URL publik dengan API key mentah. Gunakan **Cloudflare Service Bindings**:

- Berjalan **internal di edge** tanpa pernah menyentuh internet publik (zero-latency, tidak terhitung sebagai subrequest internet eksternal).
- Tidak memerlukan pembukaan endpoint admin ke publik ataupun pengaturan CORS lintas domain.
- Tetap terisolasi ketat pada Account ID Cloudflare yang sama.

### Langkah Step-by-Step Menghubungkan Dua Worker

Misalnya `vzbuilder` ingin memanggil `vzdesk` (membuat tiket support/abuse otomatis) atau `vzmail` (mengirim notifikasi publikasi/verifikasi):

#### Langkah 1 — Tambahkan `[[services]]` di `wrangler.toml` Worker Pemanggil (`vzbuilder`)

```toml
# Contoh integrasi internal dari vzbuilder ke Worker lain dalam 1 Cloudflare Account
[[services]]
binding = "VZ_DESK_SERVICE"
service = "vzdesk"

[[services]]
binding = "VZ_MAIL_SERVICE"
service = "vzmail"
```

> Untuk lingkungan staging, arahkan binding ke nama Worker staging (`service = "vzdesk-staging"`).

#### Langkah 2 — Panggil Binding Internal dari Kode Worker

```ts
interface WorkerEnv {
  VZ_DESK_SERVICE?: { fetch(request: Request): Promise<Response> };
  VZ_MAIL_SERVICE?: { fetch(request: Request): Promise<Response> };
}

// Contoh: meneruskan laporan abuse dari vzbuilder ke vzdesk secara internal
async function forwardAbuseToDesk(env: WorkerEnv, payload: Record<string, unknown>) {
  if (!env.VZ_DESK_SERVICE) return; // Aman jika vzdesk belum aktif di env tersebut

  await env.VZ_DESK_SERVICE.fetch(
    new Request('https://internal.vzdesk/internal/tickets', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-VZ-Caller': 'vzbuilder',
      },
      body: JSON.stringify(payload),
    })
  );
}
```

#### Langkah 3 — Proteksi Rute `/internal/*` di Worker Penerima

Pastikan rute `/internal/*` pada Worker penerima **ditolak** jika diakses lewat internet publik (misalnya dengan menolak request yang datang dari hostname publik, atau hanya menerimanya pada WorkerEntrypoint RPC / internal host `internal.<service>`).

---

## 3. Konfigurasi Auth0 SSO (`accounts.vz.gay` · Tenant `galbay`)

Seluruh detail konfigurasi developer berikut telah dihapus dari `Auth0Modal` di UI publik dan disimpan di sini:

- **Auth0 Custom Domain**: `accounts.vz.gay`
- **Auth0 Tenant**: `galbay`
- **Tipe Aplikasi**: Dedicated SPA / Regular Web Application untuk **VZ Builder 3-in-1**

### Daftar URL Resmi (Hanya 3 Host Kanonik)

Karena `goblog.vz.gay` selalu dialihkan 301 oleh `vz-wildcard-proxy` sebelum aplikasi dimuat, **jangan** mendaftarkan `goblog.vz.gay` di Auth0:

- **Allowed Callback URLs**:
  ```text
  https://builder.vz.gay/, https://business.vz.gay/, https://go-blog.vz.gay/
  ```
- **Allowed Logout URLs**:
  ```text
  https://builder.vz.gay/, https://business.vz.gay/, https://go-blog.vz.gay/
  ```
- **Allowed Web Origins**:
  ```text
  https://builder.vz.gay, https://business.vz.gay, https://go-blog.vz.gay
  ```

*(Tambahkan URL `https://staging-builder.vz.gay/` sementara saat pengujian staging, lalu hapus jika tidak dipakai lagi.)*

### Prinsip Isolasi Sesi Wildcard Tenant

- Cookie/token sesi Auth0 **hanya** berlaku pada 3 host portal kanonik (`builder.vz.gay`, `business.vz.gay`, `go-blog.vz.gay`).
- Situs publik milik pengguna pada 4 zona wildcard (`*.kaca.blog`, `*.jajanan.online`, `*.orgz.top`, `*.kopi.pw`) dirender sebagai HTML publik murni tanpa pernah menerima cookie sesi Auth0, sehingga kebocoran sesi lintas tenant mustahil terjadi.
