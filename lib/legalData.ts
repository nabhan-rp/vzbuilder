import type { Language } from './types';

export interface LegalSection {
  id: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface StorageProcessorRow {
  provider: string;
  roleId: string;
  roleEn: string;
  dataStoredId: string;
  dataStoredEn: string;
  policyUrl: string;
}

export interface ChangelogEntry {
  version: string;
  date: string;
  status: 'under_development';
  category: 'builder' | 'autopost' | 'domains' | 'legal' | 'seo' | 'security';
  title: Record<Language, string>;
  summary: Record<Language, string>;
  items: Record<Language, string[]>;
}

export const STORAGE_PROCESSORS: StorageProcessorRow[] = [
  {
    provider: 'Cloudflare, Inc.',
    roleId: 'Infrastruktur Cloud, Pengiriman Konten Global, Basis Data & Penyimpanan Media',
    roleEn: 'Cloud Infrastructure, Global Content Delivery, Database & Media Storage',
    dataStoredId:
      'Konfigurasi situs, blok halaman, artikel blog (*.kaca.blog), katalog produk (*.jajanan.online), jadwal publikasi otomatis, dan aset media situs.',
    dataStoredEn:
      'Site configs, page blocks, blog posts (*.kaca.blog), product catalogs (*.jajanan.online), scheduled publishing queues, and site media assets.',
    policyUrl: 'https://www.cloudflare.com/privacypolicy/',
  },
  {
    provider: 'Auth0 by Okta (accounts.vz.gay)',
    roleId: 'Autentikasi Single Sign-On (SSO) Lintas Ekosistem vz.gay',
    roleEn: 'Cross-Ecosystem Single Sign-On (SSO) Authentication',
    dataStoredId:
      'Identitas akun terverifikasi (email SSO dan profil dasar) untuk verifikasi kepemilikan situs dan izin publikasi.',
    dataStoredEn:
      'Verified account identity (SSO email and basic profile) for site ownership and publishing authorization.',
    policyUrl: 'https://www.okta.com/privacy-policy/',
  },
  {
    provider: 'JajanServer (jajanserver.com)',
    roleId: 'Sponsor Infrastruktur & Domain *.jajanan.online',
    roleEn: 'Infrastructure & *.jajanan.online Domain Sponsor',
    dataStoredId:
      'Penyediaan infrastruktur dukungan ekosistem VZ Business dan pemeliharaan edisi demo self-hosted demo.jajanan.online.',
    dataStoredEn:
      'Ecosystem sponsorship for VZ Business SaaS and hosting of the demo.jajanan.online self-hosted code demo.',
    policyUrl: 'https://jajanserver.com',
  },
];

export const LEGAL_DOCS: Record<
  Language,
  {
    terms: LegalSection[];
    privacy: LegalSection[];
  }
> = {
  id: {
    terms: [
      {
        id: 'operator',
        heading: '1. Identitas Operator & Ruang Lingkup 3-in-1',
        paragraphs: [
          'Layanan VZ Builder (builder.vz.gay), VZ Business (business.vz.gay), dan Go-Blog (go-blog.vz.gay) beserta seluruh subdomain wildcard publikasinya (*.kaca.blog, *.orgz.top, *.jajanan.online, dan *.kopi.pw) dioperasikan oleh PT Galeri Langkah Bahagia Yuwana ("galbay").',
          'Dengan membuat situs, menerbitkan artikel, membuka etalase marketplace, atau mengaktifkan jadwal auto-posting, Anda menyetujui ketentuan operasional ini serta kebijakan registri domain yang berlaku.',
        ],
      },
      {
        id: 'tld-compliance',
        heading: '2. Kepatuhan Registri TLD (.gay, ccTLD .li, .blog, .online, .top, .pw)',
        paragraphs: [
          'Seluruh konten buatan pengguna (UGC) dan subdomain wildcard wajib mematuhi aturan registri internasional masing-masing TLD tanpa pengecualian:',
        ],
        bullets: [
          'TLD .gay (GoDaddy Registry — .gay Rights Protections Policy): Dilarang keras menyebarkan ujaran kebencian, pelecehan, doxxing, atau konten anti-LGBTQ+ maupun diskriminasi.',
          'ccTLD .li (SWITCH Registry — Liechtenstein, terhubung dengan SSO & email @imy.li): Dilarang untuk phishing, spam otomatis, penipuan identitas, atau distribusi malware.',
          'Wildcard Klien (*.kaca.blog, *.orgz.top, *.jajanan.online, *.kopi.pw): Subdomain bersifat pinjam-pakai selama mematuhi aturan; penyalahgunaan seperti situs judi ilegal, penipuan transaksi, atau pelanggaran hak cipta (DMCA) akan ditangguhkan segera.',
          'Subdomain khusus demo.jajanan.online dicadangkan untuk demo paket source code self-hosted, sementara *.jajanan.online diperuntukkan bagi tenant marketplace SaaS VZ Business.',
        ],
      },
      {
        id: 'indonesia-law',
        heading: '3. Kepatuhan Hukum Republik Indonesia (UU ITE, UU PDP & PSE Komdigi)',
        paragraphs: [
          'Pengoperasian layanan tunduk pada hukum Republik Indonesia, termasuk UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP), UU Informasi dan Transaksi Elektronik (UU ITE), serta regulasi Penyelenggara Sistem Elektronik (PSE) Lingkup Privat Kementerian Komunikasi dan Digital (Komdigi).',
          'Pengguna bertanggung jawab penuh atas legalitas barang/jasa yang dijual melalui VZ Business (*.jajanan.online) dan keaslian artikel yang diterbitkan otomatis melalui Go-Blog (*.kaca.blog), dengan kuota wajar bawaan 25 artikel/hari per situs Go-Blog.',
        ],
      },
    ],
    privacy: [
      {
        id: 'data-collected',
        heading: '1. Data yang Diproses & Prinsip Minimalisasi',
        paragraphs: [
          'VZ Builder menerapkan prinsip minimalisasi data sesuai UU PDP RI. Kami hanya menyimpan data yang diperlukan untuk merender situs publik Anda, mengelola kepemilikan subdomain via Auth0 SSO (accounts.vz.gay), serta menjalankan jadwal auto-posting yang Anda buat sendiri.',
        ],
        bullets: [
          'Identitas SSO: Alamat email login dan pengenal akun terverifikasi dari accounts.vz.gay.',
          'Konten Situs: Blok visual, artikel blog, katalog produk, metadata SEO, dan jadwal auto-posting.',
          'Riwayat Publikasi: Catatan waktu eksekusi publikasi terjadwal dan webhook untuk transparansi pengguna.',
        ],
      },
      {
        id: 'security-rights',
        heading: '2. Keamanan Token, Webhook & Hak Subjek Data',
        paragraphs: [
          'Token sesi SSO tidak pernah disematkan ke halaman publik tenant wildcard (*.kaca.blog / *.jajanan.online) untuk menjaga isolasi cookie lintas situs. Kunci rahasia webhook diverifikasi secara konstan di sisi server.',
          'Anda berhak meminta akses, koreksi, ekspor arsip RSS/konten, maupun penghapusan permanen situs dan subdomain kapan saja melalui dasbor atau email privacy@vz.gay.',
        ],
      },
    ],
  },
  en: {
    terms: [
      {
        id: 'operator',
        heading: '1. Operator Identity & 3-in-1 Service Scope',
        paragraphs: [
          'VZ Builder (builder.vz.gay), VZ Business (business.vz.gay), and Go-Blog (go-blog.vz.gay) together with client wildcard subdomains (*.kaca.blog, *.orgz.top, *.jajanan.online, and *.kopi.pw) are operated by PT Galeri Langkah Bahagia Yuwana ("galbay").',
          'By creating a site, publishing articles, launching a SaaS storefront, or configuring scheduled auto-posting, you agree to these terms and the applicable domain registry policies.',
        ],
      },
      {
        id: 'tld-compliance',
        heading: '2. TLD Registry Compliance (.gay, ccTLD .li, .blog, .online, .top, .pw)',
        paragraphs: [
          'All user-generated sites and wildcard subdomains must strictly comply with international registry regulations:',
        ],
        bullets: [
          '.gay TLD (GoDaddy Registry — .gay Rights Protections Policy): Hate speech, harassment, doxxing, and anti-LGBTQ+ abuse are strictly prohibited.',
          'ccTLD .li (SWITCH Registry — Liechtenstein, bridged with @imy.li mail/SSO): Zero tolerance for phishing, automated spam, impersonation, or malware.',
          'Client Wildcards (*.kaca.blog, *.orgz.top, *.jajanan.online, *.kopi.pw): Fraudulent storefronts, illegal gambling, or copyright infringement (DMCA) result in immediate suspension.',
          'demo.jajanan.online is reserved for the self-hosted marketplace code demo, while *.jajanan.online powers multi-tenant VZ Business SaaS storefronts.',
        ],
      },
      {
        id: 'indonesia-law',
        heading: '3. Indonesian Law Compliance (UU PDP, UU ITE & PSE Komdigi)',
        paragraphs: [
          'Service operation complies with the laws of the Republic of Indonesia, including Personal Data Protection Law No. 27/2022 (UU PDP), Electronic Information and Transactions Law (UU ITE), and Komdigi Private Electronic System Operator (PSE) rules.',
        ],
      },
    ],
    privacy: [
      {
        id: 'data-collected',
        heading: '1. Data Processed & Minimization Principle',
        paragraphs: [
          'VZ Builder stores only the minimum records required to render your published websites, authenticate ownership via Auth0 SSO (accounts.vz.gay), and execute your configured auto-posting schedules.',
        ],
        bullets: [
          'SSO Identity: Verified email address and account identifier from accounts.vz.gay.',
          'Site Content: Visual blocks, blog articles, storefront products, SEO metadata, and auto-posting schedules.',
          'Execution Logs: Timestamps and outcomes of scheduled publications and webhook runs for user auditing.',
        ],
      },
      {
        id: 'security-rights',
        heading: '2. Isolation, Webhook Security & Data Subject Rights',
        paragraphs: [
          'Published tenant sites on wildcard domains are served cleanly without exposing operator SSO session cookies. You may request export or permanent deletion of your sites at any time via the workspace or privacy@vz.gay.',
        ],
      },
    ],
  },
};

export const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    version: 'v0.9.6-dev',
    date: '2026-11-30',
    status: 'under_development',
    category: 'security',
    title: {
      id: 'Transfer Kepemilikan Situs Lintas 3 Layanan (VZ Web Builder · VZ Business · Go-Blog)',
      en: 'Site Ownership Transfer Across All 3 Services (VZ Web Builder · VZ Business · Go-Blog)',
    },
    summary: {
      id: 'Menambahkan fitur Transfer Kepemilikan Situs penuh di tab Domain & Pengaturan dan dasbor Hub yang berlaku untuk ketiga jenis layanan (*.orgz.top / *.kopi.pw, *.jajanan.online, dan *.kaca.blog) lengkap dengan mode Undangan 2-Langkah (7 hari) maupun Transfer Langsung, pengaman konfirmasi subdomain, transfer aset media situs opsional, rotasi token keamanan, notifikasi email Brevo, dan pencatatan Audit Log.',
      en: 'Added full Site Ownership Transfer in Domains & Settings and Workspace Hub supporting all 3 services (*.orgz.top / *.kopi.pw, *.jajanan.online, and *.kaca.blog) with 2-Step Invitation (7-day TTL) and Direct Handover modes, subdomain confirmation guard, optional site media transfer, security token rotation, Brevo email notifications, and Audit Log trails.',
    },
    items: {
      id: [
        'Berlaku untuk Seluruh 3 Layanan: Pemilik situs VZ Web Builder (*.orgz.top / *.kopi.pw), VZ Business Marketplace (*.jajanan.online), dan Go-Blog (*.kaca.blog) kini dapat memindahkan hak pemilik penuh ke akun SSO lain (accounts.vz.gay).',
        'Dua Mode Serah Terima + Konfirmasi Anti Salah Kirim: Mendukung Undangan 2-Langkah (berlaku 7 hari dengan tombol Terima/Tolak di Hub penerima) dan Transfer Langsung Instan, keduanya mewajibkan pengetikan ulang subdomain persis serta memblokir alias internal @imy.li / mail.vz.gay.',
        'Kontrol Akses & Kebersihan Keamanan Otomatis: Opsi mempertahankan pemilik lama sebagai Kolaborator Editor, memindahkan kepemilikan aset media yang terpasang pada situs, serta rotasi otomatis token berbagi kolaborasi dan pratinjau webhook.',
        'Sinkronisasi Cloud & Jejak Audit: Perubahan pemilik langsung tersinkronisasi ke Cloudflare D1 & KV, menghapus data privat transfer pada tampilan publik, serta mencatat seluruh proses di Riwayat Transfer & Audit Log.',
      ],
      en: [
        'Applies to All 3 Services: Site owners across VZ Web Builder (*.orgz.top / *.kopi.pw), VZ Business Marketplace (*.jajanan.online), and Go-Blog (*.kaca.blog) can transfer full ownership to another accounts.vz.gay SSO account.',
        'Two Handover Modes + Subdomain Confirmation Guard: Supports 2-Step Invitation (7-day expiry with Accept/Decline banner in recipient Hub) and Direct Instant Handover, requiring exact subdomain re-entry and blocking internal @imy.li / mail.vz.gay aliases.',
        'Access Control & Security Hygiene: Options to retain previous owner as Editor collaborator, transfer site-attached media assets, and automatically rotate collaboration share & webhook tokens.',
        'Cloud Sync & Audit Trail: Ownership updates sync directly to Cloudflare D1 & KV, strip private transfer data from public views, and record immutable Transfer History & Audit Log entries.',
      ],
    },
  },
  {
    version: 'v0.9.5-dev',
    date: '2026-11-30',
    status: 'under_development',
    category: 'builder',
    title: {
      id: 'Studio Warna RGBA/CMYK & 18 Font + Upload Custom Font (/fonts/), Hunspell 12 Bahasa, Sitasi Akademik, serta Blok & Modul Komunitas Republik Jomokerto Per-Situs',
      en: 'RGBA/CMYK Color Studio & 18 Fonts + Custom Font Upload (/fonts/), 12-Language Hunspell Spell Check, Academic Citations, and Per-Site Republik Jomokerto Community Blocks & Modules',
    },
    summary: {
      id: 'Menambahkan fitur kustomisasi situs client & merchant hasil adopsi VZ Desk dan Republik Jomokerto: Studio Pemilih Warna HEX/RGBA/CMYK/Color Wheel/EyeDropper, 18 Font Bawaan terpisah (Judul, Isi, Kode) + Upload Custom Font (.woff2/.ttf/.otf) yang otomatis masuk ke Aset & Media (/fonts/), Pemeriksa Ejaan Hunspell LibreOffice 12 Bahasa, Transformasi Kapitalisasi 5 Mode, Auto-TOC, Manajer Sitasi Akademik (APA/IEEE/MLA/Chicago + BibTeX), serta Blok Studio Kartu Member PNG + Peta Pin Hybrid & Modul Komunitas Opt-In.',
      en: 'Added client and merchant per-site customization tools adopted from VZ Desk and Republik Jomokerto: HEX/RGBA/CMYK/Color Wheel/EyeDropper Color Studio, 18 Built-in Fonts (Heading, Body, Mono) + Custom Font Upload (.woff2/.ttf/.otf) integrated into Media Library (/fonts/), 12-Language Hunspell LibreOffice Spell Checker, 5-Mode Case Transform, Auto-TOC, Academic Citation Manager (APA/IEEE/MLA/Chicago + BibTeX), plus Member ID Card PNG Studio Block, Hybrid Pin Map Block, and Opt-In Community Modules.',
    },
    items: {
      id: [
        'Studio Pemilih Warna VZ Desk (di Template & Desain + Inspektor Kanan): Input HEX langsung, Native Color Wheel, EyeDropper Pipette, Slider RGBA (termasuk Alpha 10–100%), Slider Konversi CMYK, Palet Swatch Kustom, serta 7 target warna (Aksen Utama, Aksen Sekunder, Latar Halaman, Permukaan/Kartu, Header/Navbar, Kartu Sekunder, Teks Utama).',
        '18 Font Bawaan Terpisah (Judul, Isi Teks, Kode/Angka) + Upload Custom Font (.woff2, .ttf, .otf ≤ 1,5 MB) dengan verifikasi magic-byte & SHA-256 yang langsung dirender di kanvas via FontFace API dan otomatis tersimpan ke folder /fonts/ pada Aset & Media situs.',
        'Bilah Editorial VZ Desk & Hunspell LibreOffice di Editor Teks: Pemeriksa Ejaan 12 Bahasa (id_ID, en_US, jv_ID Basa Jawa, su_ID Basa Sunda, ja_JP, es_ES, fr_FR, de_DE, zh_CN, ko_KR, ar_SA, hi_IN) dengan pengupasan afiks PFX/SFX, Kamus Pribadi, impor file kamus (.dic/.aff/.oxt), Transformasi Kapitalisasi 5 Mode, Pemilih Emoji & Simbol Teknis, Auto-TOC, serta Manajer Sitasi Akademik (\\cite{key} APA/IEEE/MLA/Chicago + impor BibTeX/RIS).',
        'Blok & Modul Komunitas Opt-In Republik Jomokerto Per-Situs: Blok Studio Kartu Member / ID Card PNG (1040×640 HTML5 Canvas + QR Code + Link-in-Bio), Blok Peta Pin Interaktif Hybrid (Store Locator GPS + Denah Atlas Komunitas), Modul Dinding Timeline Komunitas Gambar-Saja Ramah CDN, dan Modul Ruang Obrolan Multi-Kanal (#channel).',
      ],
      en: [
        'VZ Desk Advanced Color Studio (in Templates & Design + Right Inspector): Direct HEX input, Native Color Wheel, EyeDropper Pipette, RGBA + Alpha sliders, CMYK conversion sliders, Custom Swatch Palette, and 7 color targets (Primary Accent, Secondary Accent, Page Background, Surface/Card, Header/Navbar, Secondary Card, Primary Text).',
        '18 Built-in Fonts (separate Heading, Body, and Monospace selectors) + Custom Font Upload (.woff2, .ttf, .otf ≤ 1.5 MB) with magic-byte & SHA-256 verification, live FontFace API canvas registration, and automatic storage in the site Media Library under /fonts/.',
        'VZ Desk Editorial Bar & LibreOffice Hunspell in Text Editor: 12-Language Spell Checker (id_ID, en_US, jv_ID Javanese, su_ID Sundanese, ja_JP, es_ES, fr_FR, de_DE, zh_CN, ko_KR, ar_SA, hi_IN) with PFX/SFX affix stripping, Personal Dictionary, custom .dic/.aff/.oxt dictionary import, 5-Mode Text Case Transform, Emoji & Technical Symbol Picker, Auto-TOC, and Academic Citation Manager (\\cite{key} APA/IEEE/MLA/Chicago + BibTeX/RIS parser).',
        'Per-Site Republik Jomokerto Community Blocks & Opt-In Modules: Member ID Card PNG Studio Block (1040×640 HTML5 Canvas + QR Code + Link-in-Bio), Hybrid Interactive Pin Map Block (GPS Store Locator + Community Atlas Pin Board), CDN-Safe Image-Only Community Timeline Wall Module, and Multi-Channel (#channel) Community Chat Module.',
      ],
    },
  },
  {
    version: 'v0.9.0-dev',
    date: '2026-11-30',
    status: 'under_development',
    category: 'builder',
    title: {
      id: 'Adopsi Modul & Blok Opsional Per-Situs untuk Client/Merchant (InkFrame Flipbook · LensaStudio · WiyataxLMS)',
      en: 'Per-Site Opt-In Modules & Canvas Blocks for Clients/Merchants (InkFrame Flipbook · LensaStudio · WiyataxLMS)',
    },
    summary: {
      id: 'Menghadirkan pilihan modul add-on (opt-in per situs) dan 4 blok kanvas interaktif baru hasil adopsi InkFrame Flipbook, LensaStudio, dan WiyataxLMS di dalam Editor Situs tanpa memenuhi portal utama, sehingga setiap client maupun merchant bebas memilih fitur yang ingin dipasang di situsnya.',
      en: 'Introduced opt-in per-site add-on modules and 4 interactive canvas blocks adopted from InkFrame Flipbook, LensaStudio, and WiyataxLMS inside the Site Editor without cluttering the main portal.',
    },
    items: {
      id: [
        '4 Blok Kanvas Opsional Baru di Studio: Blok Flipbook 3D Katalog (4 gaya transisi + efek suara Web Audio), Blok Kuis Edukatif Interaktif, Blok Booking Jadwal Layanan & Portfolio Lightbox, serta Blok Kalender Kegiatan & Unduhan Multi-CDN.',
        'Panel Modul & Add-on Situs (Opt-In per Situs): Sakelar aktif/nonaktif untuk Ulasan Bintang (1–5) & Komentar Pembaca Bersarang, Widget Tiket Bantuan Pelanggan (TKT-...), serta Open REST API v1 Situs (X-API-Key & Playground).',
        'Peningkatan Kasir Opsional Merchant (LensaStudio): Generator EMVCo QRIS Dinamis (CRC-16/CCITT-FALSE) otomatis dari QRIS statis merchant, opsi pembayaran DP (Down Payment % / Nominal) vs Lunas, Multi-Gateway WhatsApp (Direct wa.me, Fonnte, Wablas, WA Cloud API) + Pengingat Invoice, Cetak Invoice PDF, serta Ringkasan Finansial Merchant.',
        'Alat Mandiri Per-Situs (WiyataxLMS & InkFrame): Importer Artikel WordPress XML (WXR)/JSON & Dokumen (.md, .html, .txt), 5-Mode Backup & Restore Situs berverifikasi SHA-256 (.vzbk), serta Ekspor/Impor Skin Tema (JSON/XML).',
      ],
      en: [
        '4 Optional Interactive Canvas Blocks in Studio: 3D Flipbook Catalog (4 transition styles + Web Audio sound FX), Interactive Educational Quiz, Service Appointment Booking & Portfolio Lightbox, and Event Calendar & Multi-CDN Downloads.',
        'Per-Site Opt-In Add-ons Panel: Toggleable Reader Star Reviews (1–5) & Nested Replies, Customer Support Ticket Widget (TKT-...), and Per-Site Open REST API v1 (X-API-Key & Playground).',
        'Optional Merchant Checkout Upgrades (LensaStudio): EMVCo Dynamic QRIS (CRC-16/CCITT-FALSE) payload generator, Down Payment (DP % / Fixed IDR) vs Full Payment option, Multi-Gateway WhatsApp & Invoice Reminder, Printable PDF Invoice view, and Merchant Financial Summary.',
        'Self-Service Per-Site Tools (WiyataxLMS & InkFrame): WordPress XML (WXR)/JSON & Document (.md, .html, .txt) Importer, 5-Mode SHA-256 Verified Site Backup & Restore (.vzbk), and Theme Skin Export/Import (JSON/XML).',
      ],
    },
  },
  {
    version: 'v0.8.0-dev',
    date: '2026-11-30',
    status: 'under_development',
    category: 'builder',
    title: {
      id: 'Konfigurasi Pembayaran Mandiri Merchant (Matriks 6 Kanal), 3 Mode Checkout, Konfigurasi API Frontend, & VZ Pay (pay.vz.gay · Tripay)',
      en: 'Configurable Merchant Payments (6-Channel Matrix), 3 Checkout Modes, Frontend Client API Setup, & VZ Pay (pay.vz.gay · Tripay)',
    },
    summary: {
      id: 'Menggantikan pesan simulasi checkout statis pada keranjang pesanan VZ Business (*.jajanan.online) dengan sistem pembayaran mandiri merchant berbasis matriks 6 kanal (QRIS Statis, Transfer Bank/E-Wallet Manual, Checkout WhatsApp Otomatis, Tautan & API Payment Gateway Eksternal, COD/Pickup, serta VZ Pay pay.vz.gay bertenaga Tripay Coming Soon) dan 3 mode alur checkout pembeli.',
      en: 'Replaced the static simulation cart notice on VZ Business (*.jajanan.online) storefronts with a full 6-channel merchant payment matrix, 3 selectable buyer checkout flow modes, a frontend client API configurator, and an official VZ Pay (pay.vz.gay powered by Tripay) Coming Soon card.',
    },
    items: {
      id: [
        'Matriks 6 Kanal Pembayaran memungkinkan merchant mengaktifkan/menonaktifkan QRIS Statis (unggah gambar QRIS atau pilih dari Pustaka Media), Transfer Bank & E-Wallet Manual (multi-rekening dengan tombol salin 1-klik), Checkout WhatsApp dengan ringkasan pesanan otomatis, Tautan Pembayaran Eksternal, serta Bayar di Tempat (COD) / Ambil di Toko.',
        'Kartu resmi VZ Pay (pay.vz.gay · Powered by Tripay Payment Gateway) berstatus Coming Soon menampilkan pratinjau interaktif 10 channel otomatis Tripay (QRIS Dinamis, BCA/BRI/Mandiri/BNI/BSI VA, OVO, DANA, ShopeePay, Alfamart/Indomaret) yang dapat dipra-konfigurasi oleh merchant.',
        'Panel Konfigurasi API Payment Gateway via Frontend memudahkan client mengatur Endpoint REST API (Sandbox/Production), Provider Schema (Tripay, Midtrans, Xendit, Mayar, Custom REST), Kode Merchant, Header Autentikasi, serta menyimulasikan payload JSON transaksi langsung di antarmuka.',
        'Tersedia 3 Mode Alur Checkout Pembeli di Keranjang Pesanan: (1) Pilih metode bayar, tampilkan instruksi/QRIS, lalu konfirmasi WhatsApp, (2) Langsung arahkan ke WhatsApp atau tautan/API pembayaran eksternal, dan (3) Tampilkan halaman Invoice Toko (INV-...) interaktif dengan formulir unggah bukti pembayaran.',
      ],
      en: [
        '6-Channel Payment Matrix lets merchants enable/disable Static QRIS (upload QRIS image or pick from Media Library), Manual Bank & E-Wallet Transfer (multi-account with 1-click copy), Automated WhatsApp Order Summary Checkout, External Payment Links, and Cash on Delivery (COD) / Store Pickup.',
        'Dedicated VZ Pay (pay.vz.gay · Powered by Tripay Payment Gateway) Coming Soon card provides an interactive preview of 10 automated Tripay payment channels (Dynamic QRIS, Bank Virtual Accounts, E-Wallets, Convenience Stores) for merchant pre-configuration.',
        'Frontend Client API Configurator enables merchants to configure REST API endpoints (Sandbox/Production), provider schemas (Tripay, Midtrans, Xendit, Mayar, Custom REST), merchant codes, auth headers, and live JSON payload simulation directly from the frontend UI.',
        '3 Configurable Buyer Checkout Flow Modes in the storefront cart drawer: (1) Select payment method, view QRIS/instructions, and confirm via WhatsApp, (2) Direct 1-click redirect to WhatsApp or external payment link/API, and (3) Interactive Store Invoice (INV-...) page with proof-of-payment upload.',
      ],
    },
  },
  {
    version: 'v0.7.9-dev',
    date: '2026-11-29',
    status: 'under_development',
    category: 'seo',
    title: {
      id: 'Optimasi Total Editor Mobile, Panel Khusus SEO & Open Graph, serta Tab Audit Log Dasbor',
      en: 'Full Mobile Studio Editor Overhaul, Dedicated SEO & Open Graph Panel, and Dashboard Audit Log Tab',
    },
    summary: {
      id: 'Memperbaiki tampilan Studio Editor pada layar ponsel agar luas dan nyaman digunakan melalui sakelar panel 3-mode (Kanvas, Blok, Edit & Tema), menambahkan tab konfigurasi SEO & Open Graph khusus (Meta Title, Meta Description, Canonical URL, Keywords, noIndex, custom OG & Twitter Card), serta menghadirkan tab Audit Log di dasbor utama yang terhubung langsung ke riwayat aktivitas store.',
      en: 'Overhauled the mobile Studio Editor experience with a dedicated 3-pane switcher (Canvas, Blocks, Edit & Theme) and zero-collision mobile controls, introduced a dedicated SEO & Open Graph configuration panel (Meta Title, Meta Description, Canonical URL, Keywords, noIndex, custom OG & Twitter tags), and added a Dashboard Audit Log tab backed by the workspace store logs.',
    },
    items: {
      id: [
        'Studio Editor Mobile kini memisahkan bilah tab dan tombol aksi menjadi 2 baris ringkas bebas tabrakan, merapikan TopBar & DevTools menjadi 1 baris tipis, serta menggunakan sakelar panel khusus ponsel (Kanvas | Blok | Edit & Tema) agar pratinjau langsung tampil penuh 100% tanpa terjepit.',
        'Daftar situs di Hub Ruang Kerja kini menampilkan kartu responsif ramah sentuhan di layar mobile (target sentuh ≥44px) dan tombol cepat Bahasa/Tema dipindahkan ke drawer navigasi saat membuka editor di ponsel.',
        'Panel Khusus SEO & Open Graph memungkinkan penyuntingan Meta Title, Meta Description, Canonical URL (dengan validasi HTTPS), Meta Keywords, opsi noindex, serta tag Open Graph & Twitter Card kustom lengkap dengan pratinjau WhatsApp/Facebook dan inspektor HTML <head> yang langsung terpantul di /preview/[host] dan Cloudflare Worker.',
        'Tab Audit Log baru di dasbor menampilkan riwayat aktivitas terbaru (Site Published, Post Created, Template Changed, SEO Updated, Product Created, Site Created, Draft Saved, Auto-Post) dari store.logs lengkap dengan filter kategori, filter situs, pencarian, dan endpoint terautentikasi GET /api/audit-logs.',
      ],
      en: [
        'Mobile Studio Editor now stacks tabs and action controls cleanly with zero button collision, compresses TopBar and DevTools into compact single-line bars, and adds a 3-pane mobile switcher (Canvas | Blocks | Edit & Theme) so the live preview gets full viewport space.',
        'Workspace Hub now renders touch-friendly mobile site cards (≥44px targets) on narrow screens while keeping the full data table on desktop.',
        'Dedicated SEO & Open Graph Panel lets site owners customize Meta Title, Meta Description, HTTPS-validated Canonical URL, Meta Keywords, noIndex toggle, and custom Open Graph / Twitter Card metadata with live share previews and <head> tag inspection reflected directly in site rendering.',
        'New Dashboard Audit Log tab surfaces recent site actions (Site Published, Post Created, Template Changed, SEO Updated, Product Created, Site Created, Draft Saved, Auto-Post) linked to store.logs with category/site filters, search, and an authenticated GET /api/audit-logs endpoint.',
      ],
    },
  },
  {
    version: 'v0.7.8-dev',
    date: '2026-11-29',
    status: 'under_development',
    category: 'domains',
    title: {
      id: 'Integrasi Pemendek Tautan VZ Links (imy.li) Lintas Layanan dengan Penerusan Token SSO & Bypass Turnstile',
      en: 'Cross-Service VZ Links (imy.li) Shortlink Integration with SSO Token Forwarding & Turnstile Bypass',
    },
    summary: {
      id: 'Memperbarui endpoint /api/shortlinks agar meneruskan header Authorization (Bearer SSO), Origin, Referer, X-VZ-Actor-Email, dan X-VZ-Ecosystem-Key ke links.vz.gay sehingga pembuatan tautan pendek imy.li/s/ langsung lolos tanpa kendala Cloudflare Turnstile dan otomatis tertaut ke daftar shortlink akun SSO pengguna.',
      en: 'Updated /api/shortlinks to forward Authorization (SSO Bearer), Origin, Referer, X-VZ-Actor-Email, and X-VZ-Ecosystem-Key headers to links.vz.gay so imy.li/s/ shortlink creation passes without Cloudflare Turnstile challenges and automatically binds ownership to the user SSO account.',
    },
    items: {
      id: [
        'Route POST /api/shortlinks kini meneruskan header Authorization, Origin (https://builder.vz.gay atau origin HTTPS aktif), Referer, X-VZ-Actor-Email, serta X-VZ-Ecosystem-Key (opsional) saat memanggil https://links.vz.gay/api/links/shortlinks.',
        'Tautan pendek imy.li/s/ yang dibuat dari VZ Web Builder, VZ Business Marketplace, maupun Go-Blog langsung terverifikasi terhadap sesi Auth0 SSO pengguna tanpa diblokir Cloudflare Turnstile.',
        'Setiap shortlink yang dibuat otomatis ditautkan ke kepemilikan akun SSO pengguna (ownerUser) di links.vz.gay serta langsung disinkronkan ke situs/artikel/produk di Cloudflare D1 & KV.',
      ],
      en: [
        'POST /api/shortlinks now forwards Authorization, Origin (https://builder.vz.gay or active HTTPS origin), Referer, X-VZ-Actor-Email, and optional X-VZ-Ecosystem-Key headers when calling https://links.vz.gay/api/links/shortlinks.',
        'Shortlinks (imy.li/s/) created from VZ Web Builder, VZ Business Marketplace, or Go-Blog are verified directly against the user Auth0 SSO session without triggering Cloudflare Turnstile errors.',
        'Created shortlinks automatically bind to the user SSO account (ownerUser) in links.vz.gay and sync immediately to the target site, blog post, or product in Cloudflare D1 & KV.',
      ],
    },
  },
  {
    version: 'v0.7.7-dev',
    date: '2026-11-29',
    status: 'under_development',
    category: 'builder',
    title: {
      id: 'Galeri Visual 20 Template per Layanan (Pengganti Dropdown) & Pratinjau Interaktif Desktop/Mobile',
      en: '20-Template Visual Gallery Picker (Replacing Native Dropdown) & Interactive Desktop/Mobile Live Preview',
    },
    summary: {
      id: 'Mengganti dropdown pemilih template yang terpotong pada layar kecil dengan Galeri Kartu Visual yang dapat digulir penuh untuk ke-20 template di masing-masing dari 3 layanan (total 60 template), dilengkapi filter kategori, filter gaya desain, pencarian kata kunci, tombol Perbesar Galeri, serta modal Pratinjau Live interaktif mode Desktop & Mobile.',
      en: 'Replaced the native template dropdown that clipped on compact screens with a scrollable Visual Card Gallery for all 20 templates across each of the 3 services (60 templates total), featuring category filters, design style filters, keyword search, an Expand Gallery toggle, and an interactive Desktop & Mobile Live Preview modal.',
    },
    items: {
      id: [
        'Galeri Kartu Visual di modal Buat Situs Baru menggantikan elemen <select> bawaan OS sehingga seluruh 20 template per layanan (VZ Web Builder, VZ Business Marketplace, dan Go-Blog) dapat digulir naik-turun secara mulus di layar laptop kecil maupun ponsel tanpa terpotong.',
        'Dilengkapi tombol "Perbesar Galeri" (memperluas modal dari 2 kolom menjadi 3 kolom), kolom pencarian nama/kata kunci, filter gaya arsitektur (Standar, Nuxt Bento, Elementor, PHP Portal, Kreatif), serta filter kategori.',
        'Modal Pratinjau Interaktif Penuh (TemplatePreviewModal) merender tampilan langsung setiap template lengkap dengan blok, contoh artikel Go-Blog, atau katalog produk Marketplace menggunakan sakelar viewport Desktop (100%) dan Mobile (375px), navigasi Sebelumnya/Berikutnya (←/→), serta tombol "Pakai Template Ini".',
        'Panel Template & Desain di Studio Editor kini juga dilengkapi kolom pencarian instan serta tombol "Pratinjau Live" pada setiap kartu template sebelum menerapkan perubahan ke situs.',
      ],
      en: [
        'Replaced the native OS <select> in Create Site Modal with a scrollable Visual Card Gallery so all 20 templates per service (VZ Web Builder, VZ Business Marketplace, and Go-Blog) scroll smoothly on compact laptops and mobile screens without clipping.',
        'Added an "Expand Gallery" toggle (widening the modal from a 2-column to a 3-column grid), instant keyword search, style family filters (Standard, Nuxt Bento, Elementor, PHP Portal, Creative), and category filters.',
        'Built a full interactive TemplatePreviewModal rendering a live demo of each template with sample blocks, Go-Blog articles, or Marketplace products, complete with a Desktop (100%) & Mobile (375px) viewport switcher, Prev/Next (←/→) navigation, and a primary "Use This Template" action.',
        'Enhanced the Studio Editor Templates & Themes tab with instant keyword search and a "Live Preview" button on every template card prior to applying template changes.',
      ],
    },
  },
  {
    version: 'v0.7.6-dev',
    date: '2026-11-28',
    status: 'under_development',
    category: 'security',
    title: {
      id: 'Proteksi Akses Pratinjau Draf (/preview/*) & Pengetatan Menyeluruh Isolasi Data Lintas Layanan',
      en: 'Draft Preview Access Protection (/preview/*) & End-to-End Service-Wide Data Isolation Hardening',
    },
    summary: {
      id: 'Menutup celah akses publik tanpa login pada rute pratinjau draf /preview/[host], mencegah penebakan keberadaan draf (respons 404 seragam), serta mengamankan seluruh rute terkait (API tenant, kartu OG/ikon, SEO metadata artikel draf, analitik, auto-post, shortlink, pengajuan template komunitas, dan persetujuan hukum).',
      en: 'Closed unauthenticated public access to /preview/[host] draft previews, eliminated draft-existence enumeration via uniform 404 responses, and hardened all related service routes (tenant API, OG/icon generators, draft post SEO metadata, analytics, auto-posting, shortlinks, community template submissions, and legal consent).',
    },
    items: {
      id: [
        'Rute pratinjau /preview/[host] kini wajib memverifikasi sesi SSO bertanda tangan dan izin pemilik/kolaborator sebelum menampilkan situs berstatus draf; pengunjung non-login maupun akun lain menerima halaman 404 seragam ("Subdomain Belum Terdaftar") tanpa membocorkan apakah draf tersebut ada.',
        'Default pembacaan edge (findSiteByHostnameFromEdge) diubah menjadi fail-closed (tidak menyertakan draf) dan seluruh muatan tampilan publik kini disanitasi otomatis — menghapus email pemilik, pratinjau token webhook, token kolaborasi, artikel draf, serta produk non-aktif.',
        'Generator kartu OG (/api/og), ikon situs (/api/site-icon), dan metadata SEO artikel (?post=...) kini menolak situs maupun artikel berstatus draf; rute /preview/* juga ditambahkan ke disallow robots.txt serta header X-Robots-Tag: noindex, nofollow, noarchive di Cloudflare Worker.',
        'Seluruh endpoint manajemen akun (/api/analytics, /api/analytics/collect untuk draf, /api/autopost/run, /api/shortlinks, POST /api/templates/community, dan /api/legal/consent) kini mewajibkan autentikasi terverifikasi (atau rahasia cron server) dan isolasi ketat kepemilikan situs/akun.',
      ],
      en: [
        'The /preview/[host] route now enforces signed SSO session verification and owner/collaborator authorization before rendering draft sites; unauthenticated visitors and non-members receive an indistinguishable 404 ("Subdomain Belum Terdaftar") response preventing draft enumeration.',
        'Changed edge lookup defaults (findSiteByHostnameFromEdge) to fail-closed (excluding drafts) and added strict public payload sanitization stripping owner email, webhook token previews, collaboration share tokens, draft posts, and inactive products.',
        'Hardened OG image (/api/og), site icon (/api/site-icon), and post SEO metadata (?post=...) to reject draft sites and draft posts; disallowed /preview/ in robots.txt and added X-Robots-Tag: noindex, nofollow, noarchive in the Cloudflare Worker.',
        'Enforced authenticated access and per-site/per-account ownership checks across /api/analytics, /api/analytics/collect (drafts), /api/autopost/run (Bearer or X-VZ-Cron-Secret), /api/shortlinks, POST /api/templates/community, and /api/legal/consent.',
      ],
    },
  },
  {
    version: 'v0.7.5-dev',
    date: '2026-11-28',
    status: 'under_development',
    category: 'security',
    title: {
      id: 'Isolasi Storage & Cookie Berbasis Hostname (Anti-Bentrok Lintas Subdomain) + Sinkronisasi Otomatis Panel Editor Draf',
      en: 'Hostname-Scoped Storage & Cookie Prefixes (Zero Cross-Subdomain Collisions) + Reactive Draft Editor Store Synchronization',
    },
    summary: {
      id: 'Memberi awalan berbasis hostname pada seluruh kunci LocalStorage, SessionStorage, dan Cookie sesi (builder_vz_gay, desk_vz_gay, games_vz_gay, dll.) untuk mencegah tabrakan sesi/token antar layanan, serta memperbaiki sinkronisasi panel editor agar memilih draf langsung mengisi judul, konten, dan seluruh metadata dari store.',
      en: 'Prefixed all LocalStorage, SessionStorage, and Session Cookie keys with the active hostname scope (builder_vz_gay, desk_vz_gay, games_vz_gay, etc.) to eliminate state/token collisions across sibling hosts, and fixed editor panel state synchronization so selecting a draft immediately populates title, content, and all metadata from the data store.',
    },
    items: {
      id: [
        'Seluruh kunci LocalStorage/SessionStorage kini menggunakan awalan hostname (<host_scope>::<key>, mis. builder_vz_gay::vz_builder_theme & builder_vz_gay::vz_builder_legal_consents_v1) dan cookie sesi menggunakan __Host-<host_scope>__vz_session pada HTTPS (atau <host_scope>__vz_session di HTTP lokal), sehingga desk.vz.gay, games.vz.gay, dan builder.vz.gay terisolasi 100%.',
        'Pembersihan saat logout hanya menyapu kunci milik hostname aktif serta sisa token Auth0 SPA tanpa mengganggu preferensi atau state layanan subdomain lain.',
        'Sinkronisasi panel editor blog & produk kini ditarik langsung dari store secara reaktif: mengklik seluruh area kartu draf langsung mengisi Judul, Slug, Nama Penulis, Ringkasan SEO, Gambar Sampul, Konten Markdown/HTML, dan Tag secara penuh tanpa kotak kosong.',
        'Perubahan metadata/status draf dari store langsung tersinkronisasi ke editor bila tidak ada ketikan belum tersimpan, sedangkan draf yang dihapus akan mereset formulir secara bersih.',
      ],
      en: [
        'Scoped all LocalStorage/SessionStorage keys with the active hostname (<host_scope>::<key>, e.g., builder_vz_gay::vz_builder_theme & builder_vz_gay::vz_builder_legal_consents_v1) and upgraded session cookies to __Host-<host_scope>__vz_session on HTTPS (<host_scope>__vz_session on local HTTP), fully isolating desk.vz.gay, games.vz.gay, and builder.vz.gay.',
        'Sign-out cleanup strictly clears keys belonging to the active hostname scope and stale Auth0 SPA tokens without touching sibling subdomain prefixes.',
        'Rebuilt Blog & Product editor synchronization directly against the authoritative site store: clicking anywhere on a draft card immediately populates Title, Slug, Author Name, SEO Excerpt, Cover Image, Content, and Tags with zero empty-form regressions.',
        'Store updates and status toggles re-hydrate clean editor fields automatically while preserving active unsaved edits and resetting cleanly if the selected draft is deleted.',
      ],
    },
  },
  {
    version: 'v0.7.4-dev',
    date: '2026-11-28',
    status: 'under_development',
    category: 'security',
    title: {
      id: 'Sembunyikan Menu Utama di Mode Editor (ala desk.vz.gay), Stabilitas Sesi Media Lintas Isolate & Pembersihan Total Saat Logout',
      en: 'Collapsible Editor Sidebar (desk.vz.gay style), Cross-Isolate Media Session Stability & Complete Logout State Isolation',
    },
    summary: {
      id: 'Menambahkan tombol sembunyikan/tampilkan sidebar utama di Studio Editor (plus pintasan Ctrl+\\), menyatukan kunci tanda tangan sesi media di D1+KV dengan cookie __Host- terisolasi per host agar pratinjau/tab baru media tidak lagi 403 secara acak, serta menghapus seluruh sisa daftar file/situs saat logout atau belum login.',
      en: 'Added a desktop sidebar collapse toggle in Studio Editor (plus Ctrl+\\ shortcut), unified the media session signing key across Cloudflare isolates via D1+KV with host-only __Host- cookies to eliminate intermittent 403s on thumbnails and new-tab opens, and cleared all account data in SSR and client state upon logout.',
    },
    items: {
      id: [
        'Tombol sembunyikan/tampilkan menu utama di sisi kiri tombol "Kembali ke Hub" saat membuka Studio Editor (tersimpan di preferensi browser & mendukung pintasan Ctrl+\\ / Cmd+\\), memberi ruang kanvas editor 100% penuh seperti desk.vz.gay.',
        'Kunci penandatanganan sesi media kini dipersistensikan terpusat di Cloudflare D1 (builder_system_meta) dan KV sehingga semua isolate Worker memverifikasi cookie sesi secara konsisten — menghilangkan bug gambar hilang/403 acak saat dibuka di tab baru.',
        'Cookie sesi media dipindah ke __Host-vz_builder_session (Path=/; HttpOnly; Secure; SameSite=Lax pada HTTPS produksi) agar tidak pernah bentrok dengan cookie subdomain lain seperti desk.vz.gay atau games.vz.gay, disertai auto-retry 1× jika sesi baru saja diperbarui.',
        'SSR halaman awal dan proses Logout kini membersihkan seluruh state situs, aset media, folder, jadwal auto-posting, Recycle Bin, penyimpanan browser lokal, dan cookie sesi secara menyeluruh sehingga pengguna yang sudah keluar tidak lagi melihat daftar file atau email akun sebelumnya.',
      ],
      en: [
        'Added a main sidebar hide/show toggle button next to "Back to Hub" inside Studio Editor (persisted in browser preferences with Ctrl+\\ / Cmd+\\ shortcut) for a full-width editing canvas matching desk.vz.gay.',
        'Persisted the cluster-wide media session signing key in Cloudflare D1 (builder_system_meta) and KV so every Worker isolate verifies signed cookies consistently — eliminating intermittent 403 errors on thumbnails and Open in New Tab.',
        'Upgraded the production session cookie to host-only __Host-vz_builder_session (Path=/; HttpOnly; Secure; SameSite=Lax) to prevent cross-subdomain cookie collisions with desk.vz.gay / games.vz.gay, paired with automatic 1× thumbnail retry.',
        'Hardened initial SSR hydration, /api/autopost, and Logout to wipe sites, media, folders, jobs, Recycle Bin counters, local storage caches, and session cookies so signed-out sessions never leak prior account data.',
      ],
    },
  },
  {
    version: 'v0.7.3-dev',
    date: '2026-11-28',
    status: 'under_development',
    category: 'security',
    title: {
      id: 'Perbaikan Preview Media Privat (Cookie HttpOnly), Edit Draf Blog & Produk, Render Gambar Markdown, serta Publikasi Konsisten D1',
      en: 'Private Media Preview (HttpOnly Cookie), Blog Draft & Product Editing, Markdown Image Rendering & D1-Consistent Publishing',
    },
    summary: {
      id: 'Menuntaskan bug 403 pada pratinjau aset milik sendiri, menambahkan fitur edit penuh untuk draf/artikel blog & produk marketplace, mendukung render gambar Markdown/HTML di situs live & Worker fallback, menghilangkan stale cache publikasi, serta memperketat isolasi akses API situs.',
      en: 'Resolved 403 errors on owner media thumbnails/new-tab opens, added full editing for blog drafts/posts and marketplace products, enabled Markdown image rendering across live sites and Worker fallback, eliminated stale KV publishing lag via D1-first freshness checks, and tightened site API access isolation.',
    },
    items: {
      id: [
        'Sesi baca media privat via cookie HttpOnly bertanda tangan HMAC-SHA256 (/api/auth/session) untuk permintaan GET/HEAD agar thumbnail Manajer Aset dan Open in New Tab milik pemilik langsung tampil tanpa 403, sambil tetap mewajibkan Bearer token pada seluruh operasi ubah/hapus.',
        'Editor Blog & Produk Marketplace kini mendukung mode Edit penuh untuk draf maupun item terbit (mengisi judul, slug unik, ringkasan, sampul, konten/harga/stok ke form editor), tombol Batal Edit, pratinjau artikel langsung, serta banner peringatan otomatis jika situs masih berstatus DRAF.',
        'Parser Markdown aman terpadu (/lib/safeMarkdown.ts) kini merender gambar ![alt](/api/media/...), tabel, blok kode, heading, dan tautan aman secara konsisten di Split Preview Studio, halaman publik situs tenant, maupun Cloudflare Edge Worker fallback.',
        'Pembacaan tenant publik kini membandingkan timestamp D1 dan KV (mengambil data terbaru, auto-migrate kolom payload_json, dan menghapus cache stale s-maxage=300) agar artikel yang baru diterbitkan langsung tampil di subdomain *.kaca.blog / *.orgz.top / *.kopi.pw / *.jajanan.online.',
        'Hardening keamanan & audit: isolasi ketat daftar situs per akun SSO di GET /api/sites, penyaringan data internal pada GET /api/sites/[id], pemblokiran akses publik terhadap aset privat yang hanya tertaut di draf blog, serta deteksi Self-Audit untuk slug ganda dan situs masih draf.',
      ],
      en: [
        'Signed HMAC-SHA256 HttpOnly session cookie (/api/auth/session) for read-only GET/HEAD media access so owner thumbnails and new-tab opens load without 403 while keeping all mutations strictly Bearer-authenticated.',
        'Full Edit mode for Blog drafts/posts and Marketplace products (populating form fields, unique slug guards, Cancel Edit, direct article preview, fail-closed save rollback, and draft-site warning banners with one-click publish).',
        'Unified safe Markdown renderer (/lib/safeMarkdown.ts) rendering embedded ![alt](/api/media/...) images, tables, code fences, headings, and sanitized links across Studio Split Preview, tenant SSR, and Cloudflare Worker fallback.',
        'Freshness-first D1 vs KV tenant resolution with automatic D1 column migration and no stale 300s edge cache so newly published articles appear immediately on live subdomains.',
        'Security & audit hardening: strict per-account scoping on GET /api/sites, private field stripping on public GET /api/sites/[id], blocking public leaks of private media linked only in blog drafts, and Self-Audit checks for duplicate slugs and unpublished draft sites.',
      ],
    },
  },
  {
    version: 'v0.7.2-dev',
    date: '2026-11-28',
    status: 'under_development',
    category: 'security',
    title: {
      id: 'Perbaikan Persistensi Upload Media, Folder Kustom & Recycle Bin (Dual-Sync D1 + KV + R2)',
      en: 'Media Upload, Custom Folders & Recycle Bin Persistence Fix (Dual-Sync D1 + KV + R2)',
    },
    summary: {
      id: 'Memperbaiki bug foto yang menghilang setelah 1 detik dan tetap kosong saat F5 di Cloudflare Workers dengan inisialisasi otomatis tabel D1, cadangan metadata KV, hidrasi lintas isolate, serta pelaporan error penyimpanan yang jujur.',
      en: 'Fixed the bug where uploaded photos disappeared after 1 second and stayed empty after F5 on Cloudflare Workers via D1 auto-initialized tables, KV metadata fallback, cross-isolate hydration, and fail-closed storage error reporting.',
    },
    items: {
      id: [
        'Auto-init tabel media_assets dan media_folders di Cloudflare D1 (CREATE TABLE IF NOT EXISTS) dipadukan dengan cadangan metadata penuh di Cloudflare KV agar seluruh aset, folder kustom, berbagi SSO, dan Recycle Bin 14 hari tetap utuh lintas Worker isolate maupun refresh F5.',
        'Hidrasi cloud penuh pada semua endpoint media (/api/media/upload, /api/media/[id], /api/media/[id]/share, /api/media/check-hash, /api/media/folders), /api/trash, serta SSR halaman awal.',
        'Verifikasi tulis R2 dan D1/KV secara fail-closed (HTTP 503 + rollback biner otomatis jika gagal) sehingga antarmuka menampilkan error jelas dan tidak pernah menampilkan banner hijau palsu.',
        'Request guard monotonik pada BuilderShell mencegah respons refresh lama menimpa aset yang baru diunggah, serta isolasi cek duplikat SHA-256 ketat per akun SSO.',
      ],
      en: [
        'Auto-initialized media_assets and media_folders tables in Cloudflare D1 paired with full Cloudflare KV metadata fallback so assets, custom folders, SSO shares, and 14-day Recycle Bin items persist across Worker isolates and F5 reloads.',
        'Enabled edge hydration across all media routes (/api/media/upload, /api/media/[id], /api/media/[id]/share, /api/media/check-hash, /api/media/folders), /api/trash, and initial SSR page load.',
        'Enforced fail-closed R2 + D1/KV persistence checks (HTTP 503 with automatic R2 rollback on metadata write failure) so failed uploads always show explicit errors without false green banners.',
        'Added a monotonic request guard in BuilderShell to prevent stale refreshes from clobbering freshly uploaded assets, plus strict per-account SSO isolation on SHA-256 duplicate checks.',
      ],
    },
  },
  {
    version: 'v0.7.1-dev',
    date: '2026-11-28',
    status: 'under_development',
    category: 'security',
    title: {
      id: 'Perbaikan Anti-Flapping Subdomain Checker, HTTP 404 Unclaimed & Auto-Retry 1×',
      en: 'Anti-Flapping Subdomain Checker, HTTP 404 Unclaimed & 1× Auto-Retry Fix',
    },
    summary: {
      id: 'Menghilangkan hasil cek subdomain yang berubah-ubah pada zona wildcard (*.orgz.top, *.kaca.blog, *.kopi.pw, *.jajanan.online) melalui respons HTTP 404 + header X-VZ-Tenant-Status: unclaimed, pembacaan cerdas 32 KB sekali jalan, dan retry otomatis 1×.',
      en: 'Eliminates inconsistent/flapping subdomain checks on wildcard-proxied zones via explicit HTTP 404 + X-VZ-Tenant-Status: unclaimed headers, single-pass 32 KB smart HTML inspection, and automatic 1× retry with mandatory re-check on timeout.',
    },
    items: {
      id: [
        'Halaman "Subdomain Belum Terdaftar" pada /preview/[host] dan Cloudflare Edge Worker kini mengembalikan HTTP 404 disertai header X-VZ-Tenant-Status: unclaimed dan X-Robots-Tag: noindex, nofollow.',
        'Subdomain Checker diperbarui ke permintaan GET tunggal hingga 32 KB dengan pengenalan eksplisit halaman unclaimed VZ Builder serta pencegahan cache baseline yang gagal/timeout.',
        'Ditambahkan retry otomatis 1× untuk DNS/HTTP probe; jika tetap timeout setelah retry, sistem menahan proses (wajib klik Cek Ulang) dan menyediakan tautan Buka di Browser.',
      ],
      en: [
        'Unregistered subdomains on /preview/[host] and Cloudflare Edge Worker now return HTTP 404 with X-VZ-Tenant-Status: unclaimed and X-Robots-Tag: noindex, nofollow headers.',
        'Upgraded Subdomain Checker to single-pass 32 KB bounded GET with explicit VZ Builder unclaimed detection, script-stripped structural fingerprinting, and non-poisoning baseline cache.',
        'Added automatic 1× retry for DNS/HTTP probes; persistent timeouts fail closed with a mandatory Re-check button plus a direct Open in Browser link.',
      ],
    },
  },
  {
    version: 'v0.7.0-dev',
    date: '2026-11-28',
    status: 'under_development',
    category: 'builder',
    title: {
      id: 'Mode Mulai dari 0 (Tanpa Template / DIY) untuk Go-Blog, Web Builder & Marketplace',
      en: 'Start from Scratch (No-Template DIY Mode) across Go-Blog, Web Builder & Marketplace',
    },
    summary: {
      id: 'Pengguna kini tidak lagi diwajibkan memilih template saat membuat situs baru — tersedia opsi default Mulai dari 0 (Kanvas 0 Blok & Pure HTML/CSS/JS Halaman Penuh), kontrol bebas Header/Footer bawaan, serta tombol Lepas Template ke Mode DIY di Studio.',
      en: 'Users are no longer required to pick a template when creating a new site — introducing default Start from Scratch options (0-Block Blank Canvas & Pure Full-Page HTML/CSS/JS DIY), toggleable Header/Footer chrome, and one-click Detach Template to DIY inside Studio.',
    },
    items: {
      id: [
        'Dua pilihan sejajar di modal Buat Situs Baru ("Mulai dari 0 / Tanpa Template" sebagai default & "Pilih Template") untuk Go-Blog, VZ Web Builder, dan VZ Business Marketplace.',
        'Dua sub-mode kanvas bersih DIY: "Kanvas 0 Blok (Visual DIY)" tanpa blok/artikel/produk dummy, serta "Pure HTML/CSS/JS DIY" dengan halaman penuh sandbox terisolasi tanpa ketergantungan blok template.',
        'Kontrol independen Tampilkan/Sembunyikan Header Bawaan dan Footer Bawaan saat pembuatan situs, di Editor Kode Kustom, maupun di panel Template & Desain.',
        'Tombol "Lepas Template ke Mode DIY" dengan dialog konfirmasi aman di panel Template & Desain agar situs lama dapat dikosongkan ke mode DIY tanpa menghapus daftar artikel maupun produk.',
      ],
      en: [
        'Side-by-side creation choices in Create Site Modal ("Start from Scratch / DIY" default & "Choose Template") across Go-Blog, VZ Web Builder, and VZ Business Marketplace.',
        'Two clean DIY canvas modes: "0-Block Visual DIY Canvas" with zero demo blocks/posts/products, and "Pure HTML/CSS/JS DIY" full-viewport isolated sandbox mode.',
        'Independent Show/Hide Default Header & Footer toggles during site creation, inside Code Studio, and inside Templates & Design.',
        'One-click "Detach Template to DIY" safe confirmation modal inside Templates & Design so existing sites can return to a blank DIY slate while preserving posts and products.',
      ],
    },
  },
  {
    version: 'v0.6.0-dev',
    date: '2026-11-28',
    status: 'under_development',
    category: 'builder',
    title: {
      id: '+24 Template Kreatif Independen (60 Total) & Mesin Multi-Layout Struktural',
      en: '+24 Independent Creative Templates (60 Total) & Structural Multi-Layout Engine',
    },
    summary: {
      id: 'Setiap layanan (VZ Web Builder, VZ Business, Go-Blog) kini memiliki 20 template terpisah dengan 9 arsitektur layout struktural berbeda — tampil 100% identik di Studio maupun subdomain publik live.',
      en: 'Each service (VZ Web Builder, VZ Business, Go-Blog) now offers 20 isolated templates across 9 distinct structural layout architectures — rendered 100% identically in Studio and live public subdomains.',
    },
    items: {
      id: [
        'Penambahan 8 template baru per layanan (total 20 per layanan / 60 keseluruhan) yang sepenuhnya terisolasi lintas layanan: Elementor Full-Bleed, Nuxt Dark Bento, PHP Portal 2–3 Kolom Boxed, Koran Broadsheet & Docs Sidebar Kiri, Neo-Brutalist, Retro Web 1.0 / Tabel Harga, dan Split-Screen Sticky.',
        'Pembaruan mesin render TenantSiteRenderer & routing worker publik agar sidebar interaktif, grid Bento, panel keranjang 3-kolom, tabel harga monospace, serta tampilan baca artikel (/post/<slug>) identik penuh antara pratinjau Studio dan subdomain live (*.kaca.blog, *.orgz.top, *.kopi.pw, *.jajanan.online).',
        'Dialog konfirmasi aman 2 opsi saat berganti template: "Terapkan Layout & Gaya Saja (Konten Aman)" untuk menjaga blok/artikel/produk yang sudah ada, atau "Terapkan + Reset Blok Bawaan".',
        'Filter Gaya Layout, pratinjau wireframe arsitektur per kartu template, serta pemilih Kerangka Layout mandiri di tab Template & Desain.',
      ],
      en: [
        'Added 8 new templates per service (20 per service / 60 total) with strict cross-service isolation: Elementor Full-Bleed, Nuxt Dark Bento, Classic PHP 2–3 Column Boxed Portals, Broadsheet Newspaper & Left Docs Sidebar, Neo-Brutalist, Retro Web 1.0 / Price-List Table, and Sticky Split-Screen.',
        'Upgraded TenantSiteRenderer and public Worker routing so interactive sidebars, Bento grids, 3-column wholesale cart panels, monospace price-lists, and /post/<slug> readers render 100% identically across Studio Preview and live subdomains.',
        'Safe 2-option template switching modal: "Apply Layout & Style Only (Keep Content)" vs "Apply + Reset Starter Blocks".',
        'Added Layout Style Family filters, architectural wireframe previews per template card, and an independent Layout Shell selector in the Templates & Design tab.',
      ],
    },
  },
  {
    version: 'v0.5.0-dev',
    date: '2026-11-27',
    status: 'under_development',
    category: 'seo',
    title: {
      id: 'Identitas Visual 3-Domain, Favicon Unik & Rich Social Share Cards (WA, Telegram, LINE, IG, FB)',
      en: 'Distinct 3-Domain Brand Icons, Favicons & Rich Social Share Cards (WA, Telegram, LINE, IG, FB)',
    },
    summary: {
      id: 'Setiap domain pembuat (builder.vz.gay, business.vz.gay, go-blog.vz.gay) dan setiap situs/artikel pengguna kini memiliki logo, favicon PNG, kartu OpenGraph, Twitter Card, serta Schema.org JSON-LD tersendiri.',
      en: 'Each platform domain (builder.vz.gay, business.vz.gay, go-blog.vz.gay) and every user site/article now serves its own distinct logo, PNG favicon, OpenGraph card, Twitter Card, and Schema.org JSON-LD.',
    },
    items: {
      id: [
        'Logo, avatar, favicon, dan banner OpenGraph (1200×630) terpisah untuk VZ Web Builder (Cobalt), VZ Business (Emerald), dan Go-Blog (Indigo).',
        'Meta tag lengkap (og:title, og:description, og:image, og:image:secure_url, twitter:card, Schema.org itemprop & JSON-LD BlogPosting) agar tautan situs maupun artikel blog (/post/<slug>) menampilkan judul, cuplikan, dan gambar saat dibagikan ke WhatsApp, Telegram, LINE, Instagram, dan Facebook.',
        'Generator otomatis kartu OG PNG (/api/og) dan ikon/favicon PNG per situs (/api/site-icon) bila pengguna belum mengunggah gambar kustom.',
        'Pratinjau langsung Social Share (WA/Telegram, FB/LINE/IG, Google Search) serta skor kesiapan SEO di tab Domain & SEO.',
      ],
      en: [
        'Dedicated logos, avatars, favicons, and 1200×630 OpenGraph banners for VZ Web Builder (Cobalt), VZ Business (Emerald), and Go-Blog (Indigo).',
        'Complete social meta tags (og:title, og:description, og:image, og:image:secure_url, twitter:card, Schema.org itemprop & BlogPosting JSON-LD) so site and article links (/post/<slug>) display title, snippet, and cover image on WhatsApp, Telegram, LINE, Instagram, and Facebook.',
        'Automatic dynamic PNG OpenGraph card (/api/og) and per-site PNG favicon (/api/site-icon) fallback when no custom image is uploaded.',
        'Live Social Share Preview (WA/Telegram, FB/LINE/IG, Google Search) and SEO Readiness Score inside the Domains & SEO editor tab.',
      ],
    },
  },
  {
    version: 'v0.4.0-dev',
    date: '2026-11-26',
    status: 'under_development',
    category: 'security',
    title: {
      id: 'Hardening Keamanan, Recycle Bin 14 Hari, Isolasi Aset & Audio, Simpan Draf, serta Responsivitas Mobile',
      en: 'Security Hardening, 14-Day Recycle Bin, Media Isolation & Audio, Save Draft & Mobile Responsiveness',
    },
    summary: {
      id: 'Perbaikan menyeluruh hasil pengujian mandiri mencakup autentikasi kolaborasi SSO, isolasi aset media, penyimpanan audio + meteran kuota R2, Recycle Bin 14 hari, dan sinkronisasi D1/KV.',
      en: 'Comprehensive QA & security upgrade covering SSO collaboration auth, per-account media isolation, audio uploads + R2 quota meter, 14-day Recycle Bin, and D1/KV synchronization.',
    },
    items: {
      id: [
        'Tautan situs Terbit kini mengarah langsung ke subdomain live (https://<hostname>) + tombol Simpan Draf di Editor, Modal Buat Situs, dan Composer Go-Blog.',
        'Sinkronisasi kolaborasi SSE anti cursor-jumping serta verifikasi token Auth0 SSO wajib pada halaman /edit/[token] dan API kolaborasi.',
        'Isolasi aset media per akun SSO (Privat/Dibagikan/Publik), tab "Shared With Me", dukungan unggah Audio (MP3/WAV/OGG/M4A ≤15 MB → kompresi ≤5 MB), meteran kuota penyimpanan, serta kebijakan non-embed VZ Files (files.vz.gay).',
        'Recycle Bin 14 hari lintas Go-Blog/Builder/Business dengan dialog konfirmasi Batal/Ya, penahanan subdomain selama masa pemulihan, dan konfirmasi ketik frasa bergaya GitHub untuk Kosongkan Recycle Bin.',
        'Perbaikan tata letak responsif mobile (390×844), Subdomain Availability Checker (DNS + HTTP + Wildcard Baseline), dan panel Service Health.',
      ],
      en: [
        'Published sites now link directly to live subdomains (https://<hostname>) alongside Save Draft actions across the Editor, Create Site modal, and Go-Blog composer.',
        'Anti-cursor-jumping collaborative SSE sync and mandatory Auth0 SSO verification for /edit/[token] and collaboration endpoints.',
        'Per-account media isolation (Private/Shared/Public), "Shared With Me" tab, Audio upload support (MP3/WAV/OGG/M4A ≤15 MB → ≤5 MB compressed), account storage quota meter, and VZ Files non-embed policy.',
        '14-day Recycle Bin across Go-Blog/Builder/Business with Cancel/Confirm soft-delete, subdomain hold during recovery, and GitHub-style typed confirmation for Empty Recycle Bin.',
        'Mobile responsive fixes (390×844), Subdomain Availability Checker (DNS + HTTP + Wildcard Baseline), and Service Health monitor.',
      ],
    },
  },
  {
    version: 'v0.3.0-dev',
    date: '2026-11-25',
    status: 'under_development',
    category: 'autopost',
    title: {
      id: 'Mesin Auto-Posting Terjadwal, Webhook & Platform 3-in-1',
      en: 'Scheduled Auto-Posting Engine, Webhooks & 3-in-1 Platform',
    },
    summary: {
      id: 'Penyatuan builder.vz.gay, business.vz.gay, dan go-blog.vz.gay dalam satu ekosistem terpadu dengan penjadwalan publikasi otomatis.',
      en: 'Unified builder.vz.gay, business.vz.gay, and go-blog.vz.gay in one workspace with scheduled auto-publishing.',
    },
    items: {
      id: [
        'Aturan subdomain eksklusif: Go-Blog khusus *.kaca.blog, Marketplace khusus *.jajanan.online, dan Personal Builder khusus *.orgz.top & *.kopi.pw.',
        'Publikasi terjadwal otomatis + tombol eksekusi manual dan pemicu Webhook JSON tervalidasi.',
        'Generator RSS 2.0, Sitemap XML, dan Schema.org JSON-LD otomatis per subdomain situs.',
      ],
      en: [
        'Strict subdomain exclusivity: Go-Blog locked to *.kaca.blog, Marketplace locked to *.jajanan.online, and Personal Builder limited to *.orgz.top & *.kopi.pw.',
        'Automated scheduled publishing plus instant run controls and validated JSON webhooks.',
        'Automatic RSS 2.0, XML Sitemap, and Schema.org JSON-LD generation per site subdomain.',
      ],
    },
  },
  {
    version: 'v0.2.0-dev',
    date: '2026-11-22',
    status: 'under_development',
    category: 'builder',
    title: {
      id: 'Kanvas Visual Modular & Studio Marketplace VZ Business',
      en: 'Modular Visual Canvas & VZ Business Marketplace Studio',
    },
    summary: {
      id: 'Editor blok drag/reorder dengan pratinjau Desktop/Tablet/Mobile dan katalog produk QRIS.',
      en: 'Block-based visual builder with Desktop/Tablet/Mobile preview and QRIS product catalog.',
    },
    items: {
      id: [
        '9 tipe blok responsif (Hero, Features, Catalog, Blog Feed, Pricing, Testimonials, FAQ, CTA, Rich Text).',
        'Opsi mode Personal vs Business/Marketplace langsung di bawah payung builder.vz.gay.',
        'Pratinjau keranjang belanja interaktif untuk etalase *.jajanan.online.',
      ],
      en: [
        '9 responsive section blocks (Hero, Features, Catalog, Blog Feed, Pricing, Testimonials, FAQ, CTA, Rich Text).',
        'Personal vs Business/Marketplace mode switcher directly under builder.vz.gay.',
        'Interactive storefront cart preview for *.jajanan.online shops.',
      ],
    },
  },
  {
    version: 'v0.1.0-dev',
    date: '2026-11-18',
    status: 'under_development',
    category: 'legal',
    title: {
      id: 'Fondasi Ekosistem vz.gay, Subdomain Wildcard & Pusat Kepatuhan',
      en: 'vz.gay Ecosystem Foundation, Wildcard Subdomains & Compliance Center',
    },
    summary: {
      id: 'Penyelarasan identitas brand PT Galeri Langkah Bahagia Yuwana (galbay), SSO accounts.vz.gay, dan aturan subdomain.',
      en: 'Brand identity alignment for PT Galeri Langkah Bahagia Yuwana (galbay), accounts.vz.gay SSO, and subdomain rules.',
    },
    items: {
      id: [
        'Pengalihan otomatis alamat alias (goblog.vz.gay, blog.vz.gay, kaca.blog → go-blog.vz.gay) untuk kemudahan akses.',
        'Proteksi slug cadangan termasuk demo.jajanan.online untuk edisi self-hosted.',
        'Pusat Legal (.gay, ccTLD .li, UU PDP/ITE RI) dan formulir tiket laporan abuse/DMCA.',
      ],
      en: [
        'Automatic redirection of alias addresses (goblog.vz.gay, blog.vz.gay, kaca.blog → go-blog.vz.gay) for seamless access.',
        'Reserved slug protection including demo.jajanan.online for self-hosted code demos.',
        'Legal Center (.gay, ccTLD .li, Indonesian UU PDP/ITE) and validated Abuse/DMCA ticket form.',
      ],
    },
  },
];
