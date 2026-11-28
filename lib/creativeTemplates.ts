import type {
  BlogLayoutStyle,
  BlogTemplateSettings,
  BuilderLayoutStyle,
  BuilderTemplateSettings,
  BusinessLayoutStyle,
  BusinessTemplateSettings,
  Language,
  ServiceType,
  SiteBlock,
  SiteThemeConfig,
  TemplateStyleFamily,
} from './types';

function makeBlockId(prefix: string, idx: number): string {
  return `blk_${prefix}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
}

export interface CreativeTemplateBase {
  id: string;
  service: ServiceType;
  name: string;
  category: string;
  styleFamily: TemplateStyleFamily;
  tagline: string;
  theme: SiteThemeConfig;
  buildBlocks: (siteName: string, hostname: string) => SiteBlock[];
}

export interface CreativeBuilderTemplate extends CreativeTemplateBase {
  service: 'builder';
  defaultSettings: BuilderTemplateSettings;
}

export interface CreativeBusinessTemplate extends CreativeTemplateBase {
  service: 'business';
  defaultSettings: BusinessTemplateSettings;
}

export interface CreativeBlogTemplate extends CreativeTemplateBase {
  service: 'blog';
  defaultSettings: BlogTemplateSettings;
}

export const STYLE_FAMILY_OPTIONS: Array<{
  id: TemplateStyleFamily;
  labelId: string;
  labelEn: string;
}> = [
  { id: 'elementor', labelId: 'Elementor', labelEn: 'Elementor' },
  { id: 'nuxt', labelId: 'Nuxt Bento', labelEn: 'Nuxt Bento' },
  { id: 'php_classic', labelId: 'PHP Klasik', labelEn: 'Classic PHP' },
  { id: 'editorial_docs', labelId: 'Editorial & Docs', labelEn: 'Editorial & Docs' },
  { id: 'brutalist_retro', labelId: 'Brutalist & Retro', labelEn: 'Brutalist & Retro' },
  { id: 'split', labelId: 'Split Screen', labelEn: 'Split Screen' },
  { id: 'standard', labelId: 'Standar', labelEn: 'Standard' },
];

export const BUILDER_LAYOUT_STYLES: readonly BuilderLayoutStyle[] = [
  'classic_stack',
  'elementor_bands',
  'nuxt_bento',
  'php_classic_portal',
  'docs_sidebar',
  'neo_brutalist',
  'retro_terminal',
  'split_viewport',
  'editorial_monograph',
] as const;

export const BUSINESS_LAYOUT_STYLES: readonly BusinessLayoutStyle[] = [
  'classic_stack',
  'elementor_store',
  'nuxt_showcase',
  'php_katalog_klasik',
  'marketplace_portal',
  'editorial_boutique',
  'neo_brutalist_drop',
  'retro_mart',
  'split_lookbook',
] as const;

export const BLOG_LAYOUT_STYLES: readonly BlogLayoutStyle[] = [
  'classic_stack',
  'elementor_magazine',
  'nuxt_devblog',
  'php_portal_berita',
  'koran_broadsheet',
  'docs_handbook',
  'neo_brutalist_zine',
  'retro_weblog',
  'split_journal',
] as const;

export const BUILDER_LAYOUT_META: Record<
  BuilderLayoutStyle,
  { labelId: string; labelEn: string; descId: string; descEn: string }
> = {
  classic_stack: {
    labelId: 'Klasik Vertikal (Standar)',
    labelEn: 'Classic Vertical Stack',
    descId: 'Header atas bersih dengan susunan blok vertikal terpusat.',
    descEn: 'Clean top header with centered vertical section stack.',
  },
  elementor_bands: {
    labelId: 'Elementor Full-Bleed Bands',
    labelEn: 'Elementor Full-Bleed Bands',
    descId: 'Pita seksi penuh bergantian warna + split hero konversi tinggi.',
    descEn: 'Full-width alternating section bands with high-conversion split hero.',
  },
  nuxt_bento: {
    labelId: 'Nuxt Dark Bento & Glow',
    labelEn: 'Nuxt Dark Bento & Glow',
    descId: 'Kanvas gelap obsidian, glass header, dan grid Bento asimetris 12-kolom.',
    descEn: 'Obsidian dark canvas, floating glass header, and 12-col asymmetric Bento grid.',
  },
  php_classic_portal: {
    labelId: 'PHP Portal 3-Kolom Boxed',
    labelEn: 'Classic PHP 3-Column Portal',
    descId: 'Bingkai portal boxed dengan navbar solid, sidebar navigasi kiri & panel info kanan.',
    descEn: 'Boxed portal frame with solid nav bar, left directory sidebar & right info widgets.',
  },
  docs_sidebar: {
    labelId: 'Docs & Wiki Sidebar Kiri',
    labelEn: 'Docs & Wiki Left Sidebar',
    descId: 'Sidebar daftar isi menempel di kiri (sticky) + kanvas baca 70ch yang fokus.',
    descEn: 'Sticky left table-of-contents sidebar paired with focused 70ch reading column.',
  },
  neo_brutalist: {
    labelId: 'Neo-Brutalist Offset Frame',
    labelEn: 'Neo-Brutalist Offset Frame',
    descId: 'Garis tepi tegas 2px, bayangan offset tajam, dan tipografi kontras tinggi.',
    descEn: 'Crisp 2px ink borders, hard offset shadows, and bold high-contrast blocks.',
  },
  retro_terminal: {
    labelId: 'Retro Web 1.0 / Terminal',
    labelEn: 'Retro Web 1.0 / Terminal',
    descId: 'Indeks monospace terstruktur bergaya webmaster klasik & direktori cepat.',
    descEn: 'Monospace structured directory inspired by classic webmaster & terminal sites.',
  },
  split_viewport: {
    labelId: 'Split-Screen Sticky Kiri',
    labelEn: 'Split-Screen Sticky Left',
    descId: 'Panel merek & navigasi menempel di sisi kiri, konten menggulir di sisi kanan.',
    descEn: 'Sticky brand & navigation pane on the left while sections scroll on the right.',
  },
  editorial_monograph: {
    labelId: 'Editorial Monograph',
    labelEn: 'Editorial Monograph',
    descId: 'Kertas hangat arsip, tipografi kuratorial lega, dan pembagian seksi 70/30.',
    descEn: 'Warm archival paper surface with refined editorial typography and 70/30 rhythm.',
  },
};

export const BUSINESS_LAYOUT_META: Record<
  BusinessLayoutStyle,
  { labelId: string; labelEn: string; descId: string; descEn: string }
> = {
  classic_stack: {
    labelId: 'Etalase Standar',
    labelEn: 'Standard Storefront',
    descId: 'Tata letak etalase modern satu kolom utama dengan grid katalog bersih.',
    descEn: 'Modern single-column storefront flow with clean product grid.',
  },
  elementor_store: {
    labelId: 'Elementor Storefront Pro',
    labelEn: 'Elementor Storefront Pro',
    descId: 'Pita promo & hero penuh, seksi keunggulan berlatar selang-seling, dan katalog lebar.',
    descEn: 'Full-bleed promo bands, alternating feature strips, and wide product showcase.',
  },
  nuxt_showcase: {
    labelId: 'Nuxt Dark Gear Showcase',
    labelEn: 'Nuxt Dark Gear Showcase',
    descId: 'Etalase gelap bergradasi halus dengan kartu produk Bento dan sorotan unggulan.',
    descEn: 'Dark obsidian showcase with Bento product cards and featured lead item.',
  },
  php_katalog_klasik: {
    labelId: 'Toko PHP Klasik 2-Kolom',
    labelEn: 'Classic PHP 2-Column Catalog',
    descId: 'Sidebar kategori produk interaktif di kiri + daftar etalase boxed di kanan.',
    descEn: 'Interactive product category sidebar on the left with boxed catalog on the right.',
  },
  marketplace_portal: {
    labelId: 'Portal Grosir 3-Kolom + Keranjang',
    labelEn: '3-Column Wholesale Portal + Cart',
    descId: 'Kategori kiri, katalog tengah, dan ringkasan keranjang QRIS langsung di kanan.',
    descEn: 'Left category filter, center catalog, and live right-hand QRIS mini-cart widget.',
  },
  editorial_boutique: {
    labelId: 'Boutique Lookbook Editorial',
    labelEn: 'Editorial Boutique Lookbook',
    descId: 'Kanvas hangat bergaya galeri butik dengan foto besar 2-kolom & ruang napas lega.',
    descEn: 'Warm archival boutique gallery with generous 2-column lookbook spacing.',
  },
  neo_brutalist_drop: {
    labelId: 'Neo-Brutalist Merch Drop',
    labelEn: 'Neo-Brutalist Merch Drop',
    descId: 'Kartu produk bergaris tegas 2px dengan bayangan keras dan tipografi drop streetwear.',
    descEn: 'Bold 2px framed drop cards with hard offset shadows and punchy pricing.',
  },
  retro_mart: {
    labelId: 'Retro Price-List & Voucher Table',
    labelEn: 'Retro Price-List Table',
    descId: 'Tabel daftar harga ringkas monospace (SKU, Nama, Stok, Harga, Pesan) super cepat.',
    descEn: 'Compact monospace SKU/Price/Stock table engineered for rapid wholesale ordering.',
  },
  split_lookbook: {
    labelId: 'Split Lookbook Sticky Kiri',
    labelEn: 'Split Lookbook Sticky Left',
    descId: 'Identitas toko & filter kategori tetap di kiri, etalase mengalir di sisi kanan.',
    descEn: 'Sticky brand & category sidebar on the left with scrollable catalog on the right.',
  },
};

export const BLOG_LAYOUT_META: Record<
  BlogLayoutStyle,
  { labelId: string; labelEn: string; descId: string; descEn: string }
> = {
  classic_stack: {
    labelId: 'Publikasi Standar',
    labelEn: 'Standard Publication',
    descId: 'Header bersih dengan daftar artikel grid, majalah, atau daftar editorial.',
    descEn: 'Clean publication header with grid, magazine, or editorial article feed.',
  },
  elementor_magazine: {
    labelId: 'Elementor Visual Magazine',
    labelEn: 'Elementor Visual Magazine',
    descId: 'Pita tajuk utama penuh (full-bleed) dengan sorotan visual dan blok artikel lebar.',
    descEn: 'Full-bleed feature bands with bold editorial cover and wide article grid.',
  },
  nuxt_devblog: {
    labelId: 'Nuxt Dev Engineering Blog',
    labelEn: 'Nuxt Dev Engineering Blog',
    descId: 'Blog teknis gelap obsidian dengan kartu Bento, sintaks monospace, & indeks tag.',
    descEn: 'Obsidian engineering blog with Bento article cards, monospace metadata, and tag strip.',
  },
  php_portal_berita: {
    labelId: 'Portal Berita PHP 3-Kolom',
    labelEn: 'Classic PHP 3-Column News Portal',
    descId: 'Sidebar topik kiri, daftar berita utama tengah, & panel Populer/RSS di kanan.',
    descEn: 'Left topic directory, center news stream, and right-hand Popular/RSS widgets.',
  },
  koran_broadsheet: {
    labelId: 'Koran Broadsheet Klasik',
    labelEn: 'Classic Broadsheet Newspaper',
    descId: 'Kepala koran bergaris tipis, edisi tanggal, 3 kolom berita + drop-cap saat membaca.',
    descEn: 'Archival newspaper masthead, hairline rules, 3-tier front page & drop-cap reading.',
  },
  docs_handbook: {
    labelId: 'Handbook & Serial Docs Sidebar',
    labelEn: 'Handbook & Docs Left Sidebar',
    descId: 'Daftar seluruh bab/artikel menempel di sidebar kiri untuk bacaan seri berurutan.',
    descEn: 'Sticky left sidebar listing every published chapter/post for effortless navigation.',
  },
  neo_brutalist_zine: {
    labelId: 'Neo-Brutalist Indie Zine',
    labelEn: 'Neo-Brutalist Indie Zine',
    descId: 'Kartu zine independen berbingkai tebal 2px dengan offset shadow dan warna berani.',
    descEn: 'Bold 2px framed indie zine layout with hard shadows and expressive typography.',
  },
  retro_weblog: {
    labelId: 'Retro Weblog / Terminal Index',
    labelEn: 'Retro Weblog / Terminal Index',
    descId: 'Indeks kronologis minimalis YYYY-MM-DD gaya blog web awal super ringan.',
    descEn: 'Lightweight chronological YYYY-MM-DD plaintext-inspired weblog archive.',
  },
  split_journal: {
    labelId: 'Split-Screen Author Journal',
    labelEn: 'Split-Screen Author Journal',
    descId: 'Profil penulis & navigasi RSS tetap di panel kiri, esai menggulir di sisi kanan.',
    descEn: 'Sticky author profile & RSS pane on the left while essays flow on the right.',
  },
};

export function getLayoutStyleLabel(
  service: ServiceType,
  layoutStyle: string | undefined,
  lang: Language
): string {
  if (service === 'builder') {
    const key = (layoutStyle ?? 'classic_stack') as BuilderLayoutStyle;
    const item = BUILDER_LAYOUT_META[key] ?? BUILDER_LAYOUT_META.classic_stack;
    return lang === 'id' ? item.labelId : item.labelEn;
  }
  if (service === 'business') {
    const key = (layoutStyle ?? 'classic_stack') as BusinessLayoutStyle;
    const item = BUSINESS_LAYOUT_META[key] ?? BUSINESS_LAYOUT_META.classic_stack;
    return lang === 'id' ? item.labelId : item.labelEn;
  }
  const key = (layoutStyle ?? 'classic_stack') as BlogLayoutStyle;
  const item = BLOG_LAYOUT_META[key] ?? BLOG_LAYOUT_META.classic_stack;
  return lang === 'id' ? item.labelId : item.labelEn;
}

// =============================================================================
// 1. +8 NEW VZ WEB BUILDER TEMPLATES (builder.vz.gay -> *.orgz.top / *.kopi.pw)
// =============================================================================

export const EXTRA_BUILDER_TEMPLATES: CreativeBuilderTemplate[] = [
  {
    id: 'bld-elementor-agency',
    service: 'builder',
    name: 'Elementor Agency Pro',
    category: 'Elementor & Agensi',
    styleFamily: 'elementor',
    tagline:
      'Pita penuh (full-bleed) bergantian warna dengan hero 2-kolom presisi dan strip konversi bergaya page builder modern.',
    theme: {
      accentHex: '#2563EB',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'medium',
    },
    defaultSettings: {
      layoutStyle: 'elementor_bands',
      containerWidth: 'wide',
      heroVariant: 'split',
      showSectionIndex: false,
      ctaStyle: 'solid',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Full-Bleed Agency`,
        heading: `${siteName} — Bangun Produk Digital Berkonversi Tinggi`,
        subheading:
          'Tata letak pita seksi lebar bergantian kontras yang dirancang untuk agensi kreatif, produk B2B, dan halaman kampanye profesional.',
        ctaLabel: 'Jadwalkan Konsultasi',
        ctaHref: '#cta',
        secondaryCtaLabel: 'Lihat Layanan',
        alignment: 'left',
      },
      {
        id: makeBlockId('feat', 2),
        type: 'features',
        visible: true,
        eyebrow: 'Kapabilitas Inti',
        heading: 'Strategi, Desain & Implementasi End-to-End',
        subheading: 'Setiap blok tersusun dalam pita latar penuh agar ritme baca tetap segar.',
        items: [
          {
            id: 'ea_1',
            title: 'Arsitektur Landing Page',
            description: 'Struktur seksi berbasis hierarki visual yang memandu pengunjung langsung menuju aksi utama.',
            meta: '01 · Konversi',
          },
          {
            id: 'ea_2',
            title: 'Identitas Brand & UI Kit',
            description: 'Sistem tipografi, palet warna, dan komponen responsif lintas desktop maupun ponsel.',
            meta: '02 · Visual',
          },
          {
            id: 'ea_3',
            title: 'Performa Edge Global',
            description: 'Waktu muat instan dengan aset terkompresi dan struktur SEO terindeks penuh.',
            meta: '03 · Kecepatan',
          },
        ],
      },
      {
        id: makeBlockId('price', 3),
        type: 'pricing',
        visible: true,
        eyebrow: 'Paket Kerja Sama',
        heading: 'Skema Transparan Sesuai Fase Pertumbuhan',
        items: [
          {
            id: 'eap_1',
            title: 'Sprint Landing',
            description: '1 halaman penuh dengan 6 seksi terukur, formulir prospek, dan integrasi analitik.',
            meta: 'Rp 4.500.000',
          },
          {
            id: 'eap_2',
            title: 'Growth Retainer',
            description: 'Pengembangan berkelanjutan, eksperimen A/B, dan pembaruan konten bulanan.',
            meta: 'Rp 9.000.000 / bln',
          },
          {
            id: 'eap_3',
            title: 'Enterprise Custom',
            description: 'Tim desain + engineering khusus dengan SLA prioritas dan dokumentasi lengkap.',
            meta: 'Hubungi Kami',
          },
        ],
      },
      {
        id: makeBlockId('cta', 4),
        type: 'cta',
        visible: true,
        eyebrow: 'Mulai Proyek',
        heading: `Diskusikan Target Kuartal Ini Bersama ${siteName}`,
        subheading: 'Kirim ringkasan kebutuhan Anda dan terima proposal arsitektur dalam 24 jam kerja.',
        ctaLabel: 'Hubungi Tim Sekarang',
        ctaHref: '#hero',
      },
    ],
  },
  {
    id: 'bld-nuxt-bento',
    service: 'builder',
    name: 'Nuxt Obsidian Bento',
    category: 'Nuxt & Modern Dark',
    styleFamily: 'nuxt',
    tagline:
      'Kanvas gelap obsidian dengan gradasi cahaya atas halus, navbar kaca mengambang, dan grid Bento asimetris 12-kolom.',
    theme: {
      accentHex: '#00DC82',
      surfaceMode: 'dark',
      fontStyle: 'modern',
      borderRadius: 'soft',
    },
    defaultSettings: {
      layoutStyle: 'nuxt_bento',
      containerWidth: 'wide',
      heroVariant: 'centered',
      showSectionIndex: false,
      ctaStyle: 'solid',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Modern Edge Stack`,
        heading: `${siteName} — Arsitektur Cepat, Modular & Siap Skala`,
        subheading:
          'Dirancang dengan bahasa visual developer modern: permukaan kaca gelap, grid Bento presisi, dan keterbacaan kontras tinggi.',
        ctaLabel: 'Mulai Eksplorasi',
        ctaHref: '#features',
        secondaryCtaLabel: 'Dokumentasi',
        alignment: 'center',
      },
      {
        id: makeBlockId('feat', 2),
        type: 'features',
        visible: true,
        eyebrow: 'Bento Modules',
        heading: 'Satu Ekosistem Modular untuk Tim Modern',
        subheading: 'Susunan kartu Bento asimetris menonjolkan fitur paling bernilai di posisi utama.',
        items: [
          {
            id: 'nb_1',
            title: 'Zero-Config Edge Runtime',
            description: 'Publikasi langsung ke jaringan global tanpa konfigurasi server rumit, lengkap dengan SSR dan meta SEO.',
            meta: 'Core Engine',
          },
          {
            id: 'nb_2',
            title: 'Komponen Reaktif & Ringan',
            description: 'Antarmuka cepat dengan ukuran bundel minimal di semua ukuran layar.',
            meta: 'UI Layer',
          },
          {
            id: 'nb_3',
            title: 'Integrasi API & Webhook',
            description: 'Hubungkan alur otomatis dari repositori, formulir, maupun sistem internal.',
            meta: 'Automation',
          },
          {
            id: 'nb_4',
            title: 'Keamanan & Isolasi Tenant',
            description: 'Setiap subdomain berjalan terisolasi dengan kontrol akses terverifikasi.',
            meta: 'Security',
          },
        ],
      },
      {
        id: makeBlockId('testi', 3),
        type: 'testimonials',
        visible: true,
        eyebrow: 'Adopsi Tim',
        heading: 'Dipercaya Engineer & Kreator Produk',
        items: [
          {
            id: 'nbt_1',
            title: 'Rendra Saputra',
            description: '“Transisi landing page produk kami ke gaya Bento gelap membuat informasi teknis jauh lebih mudah dipindai.”',
            meta: 'Staff Frontend Engineer',
          },
          {
            id: 'nbt_2',
            title: 'Salsa Kirana',
            description: '“Tampilan modernnya langsung pas untuk rilis SaaS dan dokumentasi API publik kami.”',
            meta: 'Product Lead',
          },
        ],
      },
      {
        id: makeBlockId('cta', 4),
        type: 'cta',
        visible: true,
        eyebrow: 'Deploy Sekarang',
        heading: `Luncurkan Versi Terbaik ${siteName} Hari Ini`,
        subheading: 'Aktifkan subdomain kustom dan mulai bagikan tautan proyek ke komunitas Anda.',
        ctaLabel: 'Coba Gratis',
        ctaHref: '#hero',
      },
    ],
  },
  {
    id: 'bld-php-portal',
    service: 'builder',
    name: 'PHP Portal Klasik 3-Kolom',
    category: 'PHP & Portal Klasik',
    styleFamily: 'php_classic',
    tagline:
      'Bingkai portal boxed bergaya web klasik PHP/CMS dengan navbar solid, direktori navigasi kiri, konten tengah, dan panel info kanan.',
    theme: {
      accentHex: '#1D4ED8',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'sharp',
    },
    defaultSettings: {
      layoutStyle: 'php_classic_portal',
      containerWidth: 'wide',
      heroVariant: 'editorial',
      showSectionIndex: true,
      ctaStyle: 'solid',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `Portal Resmi · ${hostname}`,
        heading: `Selamat Datang di Portal Informasi ${siteName}`,
        subheading:
          'Tata letak portal 3-kolom terstruktur yang familiar untuk organisasi, komunitas, kampus, sekolah, dan situs informasi publik.',
        ctaLabel: 'Buka Pengumuman',
        ctaHref: '#features',
        alignment: 'left',
      },
      {
        id: makeBlockId('feat', 2),
        type: 'features',
        visible: true,
        eyebrow: 'Layanan & Menu Portal',
        heading: 'Direktori Informasi & Layanan Anggota',
        items: [
          {
            id: 'pp_1',
            title: 'Pusat Pengumuman Resmi',
            description: 'Informasi jadwal kegiatan, surat edaran, dan pembaruan berkala yang rapi.',
            meta: 'Direktori #01',
          },
          {
            id: 'pp_2',
            title: 'Arsip Dokumen & Panduan',
            description: 'Tautan cepat menuju formulir pendaftaran, tata tertib, dan berkas unduhan.',
            meta: 'Direktori #02',
          },
          {
            id: 'pp_3',
            title: 'Kontak Sekretariat',
            description: 'Jam layanan aktif, alamat email resmi, dan kanal komunikasi cepat.',
            meta: 'Direktori #03',
          },
        ],
      },
      {
        id: makeBlockId('faq', 3),
        type: 'faq',
        visible: true,
        eyebrow: 'Tanya Jawab Portal',
        heading: 'Informasi Umum Pengunjung',
        items: [
          {
            id: 'ppf_1',
            title: 'Bagaimana cara menghubungi pengurus atau admin?',
            description: 'Silakan gunakan tautan kontak pada bilah navigasi atau panel informasi di sisi kanan portal.',
          },
          {
            id: 'ppf_2',
            title: 'Apakah portal ini dapat diakses dari perangkat seluler?',
            description: 'Ya, struktur 3-kolom otomatis menyesuaikan menjadi tumpukan vertikal yang rapi di layar ponsel.',
          },
        ],
      },
    ],
  },
  {
    id: 'bld-docs-sidebar',
    service: 'builder',
    name: 'Docs & Wiki Sidebar Kiri',
    category: 'Dokumentasi & Wiki',
    styleFamily: 'editorial_docs',
    tagline:
      'Sidebar navigasi daftar seksi menempel di kiri (sticky) dengan kolom konten terfokus 70ch untuk dokumentasi & knowledge base.',
    theme: {
      accentHex: '#4F46E5',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'medium',
    },
    defaultSettings: {
      layoutStyle: 'docs_sidebar',
      containerWidth: 'wide',
      heroVariant: 'editorial',
      showSectionIndex: true,
      ctaStyle: 'solid',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `Dokumentasi · ${hostname}`,
        heading: `Panduan & Referensi Resmi ${siteName}`,
        subheading:
          'Navigasi langsung ke setiap bab melalui sidebar kiri. Cocok untuk dokumentasi produk, SOP tim, handbook sekolah, dan spesifikasi teknis.',
        ctaLabel: 'Mulai Membaca',
        ctaHref: '#richtext',
        alignment: 'left',
      },
      {
        id: makeBlockId('rt', 2),
        type: 'richtext',
        visible: true,
        eyebrow: 'Pengantar',
        heading: 'Arsitektur & Prinsip Dasar',
        body: `## Ringkasan Sistem\n${siteName} disusun agar pembaca menemukan jawaban dalam hitungan detik.\n\n### Langkah Cepat\n- Pilih topik di bilah navigasi sebelah kiri untuk melompat langsung ke seksi.\n- Gunakan struktur judul H2 dan H3 agar dokumen mudah dipindai.\n- Perbarui panduan kapan saja dari editor visual tanpa menyentuh server.`,
      },
      {
        id: makeBlockId('feat', 3),
        type: 'features',
        visible: true,
        eyebrow: 'Modul Referensi',
        heading: 'Topik Panduan Utama',
        items: [
          {
            id: 'ds_1',
            title: 'Panduan Memulai (Quickstart)',
            description: 'Langkah penyiapan awal dalam 5 menit lengkap dengan prasyarat.',
            meta: 'Bab 01',
          },
          {
            id: 'ds_2',
            title: 'Konfigurasi & Keamanan',
            description: 'Praktik terbaik pengaturan domain, izin akses, dan cadangan data.',
            meta: 'Bab 02',
          },
          {
            id: 'ds_3',
            title: 'Pemecahan Masalah',
            description: 'Daftar solusi cepat untuk kendala umum yang sering ditemui pengguna.',
            meta: 'Bab 03',
          },
        ],
      },
      {
        id: makeBlockId('faq', 4),
        type: 'faq',
        visible: true,
        eyebrow: 'Referensi FAQ',
        heading: 'Pertanyaan Teknis Umum',
        items: [
          {
            id: 'dsf_1',
            title: 'Seberapa sering dokumentasi diperbarui?',
            description: 'Setiap perubahan di Studio langsung diterbitkan ke subdomain live secara otomatis.',
          },
          {
            id: 'dsf_2',
            title: 'Bisakah saya menambahkan blok panduan baru?',
            description: 'Ya, tambahkan blok Rich Text atau FAQ baru dan tautannya otomatis muncul di sidebar kiri.',
          },
        ],
      },
    ],
  },
  {
    id: 'bld-neo-brutalist',
    service: 'builder',
    name: 'Neo-Brutalist Studio',
    category: 'Brutalist & Eksperimental',
    styleFamily: 'brutalist_retro',
    tagline:
      'Garis bingkai hitam tegas 2px, bayangan offset tajam, dan blok kontras tinggi untuk studio kreatif, desainer, dan proyek independen.',
    theme: {
      accentHex: '#F97316',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'sharp',
    },
    defaultSettings: {
      layoutStyle: 'neo_brutalist',
      containerWidth: 'standard',
      heroVariant: 'split',
      showSectionIndex: true,
      ctaStyle: 'solid',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} // INDEPENDENT STUDIO`,
        heading: `${siteName} — Desain Berani Tanpa Basa-Basi`,
        subheading:
          'Estetika Neo-Brutalist modern dengan bingkai tegas, komposisi blok grafis kuat, dan keterbacaan tajam untuk karya yang ingin menonjol.',
        ctaLabel: 'Lihat Karya Terpilih',
        ctaHref: '#features',
        secondaryCtaLabel: 'Ajak Kolaborasi',
        alignment: 'left',
      },
      {
        id: makeBlockId('feat', 2),
        type: 'features',
        visible: true,
        eyebrow: 'SELECTED WORKS',
        heading: 'Proyek & Eksperimen Visual',
        items: [
          {
            id: 'nbr_1',
            title: 'Identitas Festival Musik',
            description: 'Poster sistem modular, tipografi kinetik, dan situs jadwal interaktif.',
            meta: '2026 · BRANDING',
          },
          {
            id: 'nbr_2',
            title: 'Kampanye Produk Independen',
            description: 'Halaman rilis kontras tinggi dengan fokus cerita produk dan konversi langsung.',
            meta: '2026 · WEB DESIGN',
          },
          {
            id: 'nbr_3',
            title: 'Sistem Ikon & Zine Digital',
            description: 'Koleksi aset visual kustom bergaya cetak risograph untuk komunitas kreatif.',
            meta: '2026 · EDITORIAL',
          },
        ],
      },
      {
        id: makeBlockId('cta', 3),
        type: 'cta',
        visible: true,
        eyebrow: 'OPEN FOR COMMISSIONS',
        heading: `Punya Ide Liar? Wujudkan Bareng ${siteName}`,
        subheading: 'Slot proyek Q2–Q3 tersedia untuk brand independen, startup, dan acara budaya.',
        ctaLabel: 'Kirim Brief Proyek',
        ctaHref: '#hero',
      },
    ],
  },
  {
    id: 'bld-retro-terminal',
    service: 'builder',
    name: 'Retro Webmaster 1.0',
    category: 'Retro & Terminal',
    styleFamily: 'brutalist_retro',
    tagline:
      'Nuansa web klasik & direktori terminal monospace super ringan dengan bingkai garis tegas dan navigasi indeks instan.',
    theme: {
      accentHex: '#10B981',
      surfaceMode: 'dark',
      fontStyle: 'mono',
      borderRadius: 'sharp',
    },
    defaultSettings: {
      layoutStyle: 'retro_terminal',
      containerWidth: 'compact',
      heroVariant: 'editorial',
      showSectionIndex: true,
      ctaStyle: 'outline',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `~/sites/${hostname} $ whoami`,
        heading: `${siteName} — Direktori Webmaster & Catatan Sistem`,
        subheading:
          'Antarmuka terinspirasi web 1.0 dan terminal UNIX: cepat, bebas distraksi, berbingkai tegas, dan fokus pada informasi nyata.',
        ctaLabel: './explore_index',
        ctaHref: '#features',
        alignment: 'left',
      },
      {
        id: makeBlockId('feat', 2),
        type: 'features',
        visible: true,
        eyebrow: 'ls -la ./projects',
        heading: 'Indeks Proyek & Tautan Aktif',
        items: [
          {
            id: 'rtm_1',
            title: 'cli-toolkit/',
            description: 'Utilitas baris perintah open-source untuk otomasi build dan sinkronisasi data.',
            meta: '[ACTIVE] v2.4',
          },
          {
            id: 'rtm_2',
            title: 'homelab-notes/',
            description: 'Dokumentasi konfigurasi jaringan lokal, DNS, dan layanan self-hosted.',
            meta: '[DOCS] 18 files',
          },
          {
            id: 'rtm_3',
            title: 'webring-links/',
            description: 'Daftar situs independen, blog teknis, dan proyek komunitas pilihan.',
            meta: '[INDEX] 12 links',
          },
        ],
      },
      {
        id: makeBlockId('rt', 3),
        type: 'richtext',
        visible: true,
        eyebrow: 'cat ./README.txt',
        heading: 'Tentang Situs Ini',
        body: `## Filosofi Web Ringan\nSitus ${siteName} dibangun dengan prinsip kesederhanaan: teks terbaca tajam, navigasi jelas, dan waktu muat secepat mungkin.\n\n- Tanpa skrip pelacak berlebihan\n- Struktur semantik ramah pembaca layar\n- Dapat diakses sempurna di koneksi lambat sekalipun`,
      },
    ],
  },
  {
    id: 'bld-split-showcase',
    service: 'builder',
    name: 'Split-Screen Showcase',
    category: 'Split-Screen & Portofolio',
    styleFamily: 'split',
    tagline:
      'Layar terbelah modern: panel profil & navigasi menempel (sticky) di kiri, sementara seksi karya mengalir halus di kanan.',
    theme: {
      accentHex: '#0EA5E9',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'medium',
    },
    defaultSettings: {
      layoutStyle: 'split_viewport',
      containerWidth: 'wide',
      heroVariant: 'editorial',
      showSectionIndex: true,
      ctaStyle: 'solid',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Split Portfolio`,
        heading: `${siteName} — Kurasi Karya & Profil Profesional`,
        subheading:
          'Identitas dan navigasi utama Anda selalu terlihat di panel kiri layar desktop, memberi konteks permanen saat pengunjung menelusuri proyek di kanan.',
        ctaLabel: 'Lihat Studi Kasus',
        ctaHref: '#features',
        alignment: 'left',
      },
      {
        id: makeBlockId('feat', 2),
        type: 'features',
        visible: true,
        eyebrow: 'Studi Kasus',
        heading: 'Karya Pilihan Terkini',
        items: [
          {
            id: 'sp_1',
            title: 'Redesign Platform Edukasi',
            description: 'Meningkatkan retensi belajar 38% melalui penyederhanaan alur kelas dan dasbor progres.',
            meta: 'Product Design',
          },
          {
            id: 'sp_2',
            title: 'Sistem Desain Multi-Brand',
            description: 'Menyatukan 4 lini produk ke dalam token warna dan komponen aksesibel yang konsisten.',
            meta: 'Design System',
          },
          {
            id: 'sp_3',
            title: 'Aplikasi Keuangan Harian',
            description: 'Pengalaman pencatatan kas cepat dengan fokus kejelasan angka tabular.',
            meta: 'Mobile UX',
          },
        ],
      },
      {
        id: makeBlockId('testi', 3),
        type: 'testimonials',
        visible: true,
        eyebrow: 'Rekomendasi',
        heading: 'Kata Rekan & Klien',
        items: [
          {
            id: 'spt_1',
            title: 'Bima Mahendra',
            description: '“Sangat teliti menerjemahkan kebutuhan bisnis menjadi antarmuka yang tenang dan mudah dipakai.”',
            meta: 'VP of Product',
          },
          {
            id: 'spt_2',
            title: 'Nadia Putri',
            description: '“Kolaborasi cepat, dokumentasi desain rapi, dan hasil akhir selalu konsisten di produksi.”',
            meta: 'Engineering Manager',
          },
        ],
      },
      {
        id: makeBlockId('cta', 4),
        type: 'cta',
        visible: true,
        eyebrow: 'Kontak',
        heading: 'Terbuka untuk Proyek Selektif & Advisory',
        subheading: 'Hubungi saya langsung untuk kolaborasi desain produk atau sesi audit UX.',
        ctaLabel: 'Kirim Pesan',
        ctaHref: '#hero',
      },
    ],
  },
  {
    id: 'bld-agency-monograph',
    service: 'builder',
    name: 'Agency Monograph Editorial',
    category: 'Editorial & Arsitektur',
    styleFamily: 'editorial_docs',
    tagline:
      'Kertas arsip hangat #FBF9F5 dengan komposisi editorial 70/30 yang tenang untuk biro arsitektur, konsultan, dan kurator.',
    theme: {
      accentHex: '#7C2D12',
      surfaceMode: 'light',
      fontStyle: 'editorial',
      borderRadius: 'sharp',
    },
    defaultSettings: {
      layoutStyle: 'editorial_monograph',
      containerWidth: 'standard',
      heroVariant: 'editorial',
      showSectionIndex: true,
      ctaStyle: 'outline',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `Monograph · ${hostname}`,
        heading: `${siteName} — Ruang, Bentuk & Ketepatan Detail`,
        subheading:
          'Presentasi bergaya publikasi monograf cetak: permukaan kertas hangat, garis pemisah halus, dan proporsi ruang baca yang lapang.',
        ctaLabel: 'Telusuri Indeks Karya',
        ctaHref: '#features',
        alignment: 'left',
      },
      {
        id: makeBlockId('feat', 2),
        type: 'features',
        visible: true,
        eyebrow: 'Arsip Terpilih',
        heading: 'Karya & Praktik Studio',
        items: [
          {
            id: 'em_1',
            title: 'Paviliun Kayu & Cahaya Alami',
            description: 'Eksplorasi struktur tropis dengan ventilasi silang dan material lokal berkelanjutan.',
            meta: 'Arsitektur · 2026',
          },
          {
            id: 'em_2',
            title: 'Identitas Galeri Kontemporer',
            description: 'Sistem papan penanda, katalog pameran, dan arsip digital berstandar museum.',
            meta: 'Kurasi · 2026',
          },
        ],
      },
      {
        id: makeBlockId('rt', 3),
        type: 'richtext',
        visible: true,
        eyebrow: 'Catatan Kuratorial',
        heading: 'Pendekatan Kami Terhadap Kualitas',
        body: `## Prinsip Pengerjaan\nSetiap proyek di ${siteName} dimulai dari riset konteks, pemahaman material, dan percakapan mendalam bersama pemilik ruang.\n\n- Mengutamakan kejelasan fungsi sebelum ornamen\n- Dokumentasi terukur pada setiap tahapan\n- Hasil jangka panjang yang tetap relevan melampaui tren sesaat`,
      },
    ],
  },
];

// =============================================================================
// 2. +8 NEW VZ BUSINESS TEMPLATES (business.vz.gay -> *.jajanan.online)
// =============================================================================

export const EXTRA_BUSINESS_TEMPLATES: CreativeBusinessTemplate[] = [
  {
    id: 'biz-elementor-store',
    service: 'business',
    name: 'Elementor Storefront Pro',
    category: 'Elementor & Flagship',
    styleFamily: 'elementor',
    tagline:
      'Etalase pita penuh (full-bleed) bergaya flagship modern: strip promo mencolok, hero produk lebar, dan katalog berkonversi tinggi.',
    theme: {
      accentHex: '#059669',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'medium',
    },
    defaultSettings: {
      layoutStyle: 'elementor_store',
      catalogColumns: 3,
      showStockCount: true,
      showSku: true,
      buyButtonLabel: 'Beli Sekarang',
      promoBanner: 'Gratis Ongkir Jabodetabek min. Rp120.000 · Pembayaran QRIS Instan',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Flagship Store`,
        heading: `${siteName} — Koleksi Pilihan Langsung dari Produsen`,
        subheading:
          'Tata letak pita penuh bergaya toko flagship: promosi jelas, keunggulan jaminan mutu, dan checkout keranjang QRIS dalam satu klik.',
        ctaLabel: 'Belanja Katalog',
        ctaHref: '#catalog',
        alignment: 'left',
      },
      {
        id: makeBlockId('cat', 2),
        type: 'catalog',
        visible: true,
        eyebrow: 'Katalog Utama',
        heading: 'Produk Terlaris Minggu Ini',
        subheading: 'Stok diperbarui otomatis. Tambahkan ke keranjang untuk melihat total QRIS.',
      },
      {
        id: makeBlockId('feat', 3),
        type: 'features',
        visible: true,
        eyebrow: 'Jaminan Belanja',
        heading: `Kenapa Pelanggan Memilih ${siteName}`,
        items: [
          {
            id: 'es_1',
            title: 'Kirim di Hari yang Sama',
            description: 'Pesanan terkonfirmasi sebelum pukul 15.00 WIB diproses dan dikirim hari itu juga.',
            meta: 'Pengiriman Cepat',
          },
          {
            id: 'es_2',
            title: 'Pembayaran QRIS Otomatis',
            description: 'Mendukung seluruh e-wallet dan mobile banking tanpa biaya tambahan tersembunyi.',
            meta: 'QRIS Resmi',
          },
          {
            id: 'es_3',
            title: 'Garansi Tukar Aman',
            description: 'Jaminan penggantian cepat apabila barang diterima dalam kondisi tidak sesuai.',
            meta: '100% Terjamin',
          },
        ],
      },
    ],
  },
  {
    id: 'biz-nuxt-drop',
    service: 'business',
    name: 'Nuxt Dark Gear Drop',
    category: 'Nuxt & Dark Tech Store',
    styleFamily: 'nuxt',
    tagline:
      'Etalase gelap obsidian bergaya rilis gadget & gear modern dengan kartu Bento kaca, sorotan produk utama, dan tipografi teknis.',
    theme: {
      accentHex: '#10B981',
      surfaceMode: 'dark',
      fontStyle: 'modern',
      borderRadius: 'soft',
    },
    defaultSettings: {
      layoutStyle: 'nuxt_showcase',
      catalogColumns: 2,
      showStockCount: true,
      showSku: true,
      buyButtonLabel: 'Amankan Unit',
      promoBanner: 'Batch Rilis Terbatas · Garansi Resmi & Verifikasi SKU Asli',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Limited Hardware & Gear`,
        heading: `${siteName} — Perangkat & Aksesori Presisi`,
        subheading:
          'Desain etalase gelap berkarakter teknis untuk toko elektronik, keyboard mekanik, audio, dan periferal gaming.',
        ctaLabel: 'Lihat Rilis Aktif',
        ctaHref: '#catalog',
        alignment: 'center',
      },
      {
        id: makeBlockId('cat', 2),
        type: 'catalog',
        visible: true,
        eyebrow: 'Active Drop',
        heading: 'Katalog Perangkat Tersedia',
        subheading: 'Setiap unit disertai nomor SKU jelas dan penghitung stok langsung.',
      },
      {
        id: makeBlockId('faq', 3),
        type: 'faq',
        visible: true,
        eyebrow: 'Info Garansi & Pengiriman',
        heading: 'Pertanyaan Pembeli',
        items: [
          {
            id: 'ndf_1',
            title: 'Apakah produk bergaransi resmi?',
            description: 'Seluruh unit dilengkapi kartu garansi dan dukungan klaim langsung melalui SKU pembelian.',
          },
          {
            id: 'ndf_2',
            title: 'Bagaimana standar pengemasan pengiriman?',
            description: 'Setiap paket dikemas menggunakan pelindung ekstra dan segel keamanan.',
          },
        ],
      },
    ],
  },
  {
    id: 'biz-php-katalog',
    service: 'business',
    name: 'Toko PHP Klasik 2-Kolom',
    category: 'PHP & Toko Klasik',
    styleFamily: 'php_classic',
    tagline:
      'Struktur toko online klasik PHP/OpenCart yang praktis: sidebar filter kategori interaktif di kiri + katalog produk boxed di kanan.',
    theme: {
      accentHex: '#047857',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'sharp',
    },
    defaultSettings: {
      layoutStyle: 'php_katalog_klasik',
      catalogColumns: 3,
      showStockCount: true,
      showSku: true,
      buyButtonLabel: '+ Keranjang',
      promoBanner: 'Pilih kategori di bilah kiri untuk menyaring produk lebih cepat.',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `Toko Resmi · ${hostname}`,
        heading: `${siteName} — Katalog Belanja Lengkap & Terstruktur`,
        subheading:
          'Navigasi kategori jelas di sisi kiri memudahkan pembeli menyaring barang sesuai kebutuhan tanpa harus menggulir jauh.',
        ctaLabel: 'Mulai Belanja',
        ctaHref: '#catalog',
        alignment: 'left',
      },
      {
        id: makeBlockId('cat', 2),
        type: 'catalog',
        visible: true,
        eyebrow: 'Daftar Produk',
        heading: 'Etalase Kategori Aktif',
        subheading: 'Klik kategori di sidebar kiri untuk memfilter produk secara langsung.',
      },
    ],
  },
  {
    id: 'biz-portal-grosir',
    service: 'business',
    name: 'Portal Grosir 3-Kolom + Keranjang',
    category: 'PHP & Marketplace Grosir',
    styleFamily: 'php_classic',
    tagline:
      'Portal marketplace 3-kolom lengkap: filter kategori di kiri, katalog produk di tengah, dan panel keranjang QRIS langsung di kanan.',
    theme: {
      accentHex: '#0F766E',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'sharp',
    },
    defaultSettings: {
      layoutStyle: 'marketplace_portal',
      catalogColumns: 2,
      showStockCount: true,
      showSku: true,
      buyButtonLabel: 'Tambah Order',
      promoBanner: 'Order Grosir & Reseller · Ringkasan Keranjang Live di Panel Kanan',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `Portal Grosir · ${hostname}`,
        heading: `${siteName} — Pemesanan Cepat 3-Kolom`,
        subheading:
          'Dirancang untuk toko sembako, reseller, distributor, dan kulakan: saring kategori di kiri, pilih barang di tengah, dan pantau total belanja di kanan.',
        ctaLabel: 'Lihat Daftar Barang',
        ctaHref: '#catalog',
        alignment: 'left',
      },
      {
        id: makeBlockId('cat', 2),
        type: 'catalog',
        visible: true,
        eyebrow: 'Stok Siap Kirim',
        heading: 'Katalog Grosir & Eceran',
        subheading: 'Tambahkan beberapa item sekaligus; total keranjang terhitung otomatis di panel kanan.',
      },
    ],
  },
  {
    id: 'biz-editorial-boutique',
    service: 'business',
    name: 'Boutique Lookbook Editorial',
    category: 'Editorial & Butik',
    styleFamily: 'editorial_docs',
    tagline:
      'Kanvas arsip hangat #FBF9F5 bergaya butik kuratorial dengan kartu produk 2-kolom berfoto lega untuk fesyen, kerajinan, dan parfum.',
    theme: {
      accentHex: '#92400E',
      surfaceMode: 'light',
      fontStyle: 'editorial',
      borderRadius: 'sharp',
    },
    defaultSettings: {
      layoutStyle: 'editorial_boutique',
      catalogColumns: 2,
      showStockCount: false,
      showSku: false,
      buyButtonLabel: 'Tambahkan ke Tas',
      promoBanner: 'Edisi Kurasi Musim Ini · Kemasan Kado Eksklusif Tersedia',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `Lookbook · ${hostname}`,
        heading: `${siteName} — Kurasi Kriya & Gaya Hidup`,
        subheading:
          'Etalase bergaya majalah butik yang memberi ruang bernapas pada fotografi produk, cerita bahan, dan pengalaman memilih tanpa tergesa.',
        ctaLabel: 'Jelajahi Koleksi',
        ctaHref: '#catalog',
        alignment: 'left',
      },
      {
        id: makeBlockId('cat', 2),
        type: 'catalog',
        visible: true,
        eyebrow: 'Koleksi Terpilih',
        heading: 'Lookbook Musim Ini',
        subheading: 'Dibuat dalam jumlah terbatas dengan perhatian penuh pada detail.',
      },
      {
        id: makeBlockId('rt', 3),
        type: 'richtext',
        visible: true,
        eyebrow: 'Cerita Bahan',
        heading: 'Perawatan & Keaslian Produk',
        body: `## Komitmen Kualitas\nSetiap produk ${siteName} melewati pemeriksaan kualitas manual sebelum dikirim dalam kotak pelindung rapi.\n\n- Bahan terkurasi dari pengrajin lokal\n- Dilengkapi panduan perawatan produk\n- Opsi kartu ucapan personal saat checkout`,
      },
    ],
  },
  {
    id: 'biz-neo-brutalist',
    service: 'business',
    name: 'Neo-Brutalist Merch Drop',
    category: 'Brutalist & Streetwear',
    styleFamily: 'brutalist_retro',
    tagline:
      'Kartu produk berbingkai tegas 2px dengan offset shadow tajam untuk streetwear, merchandise band, stiker, dan brand independen.',
    theme: {
      accentHex: '#E11D48',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'sharp',
    },
    defaultSettings: {
      layoutStyle: 'neo_brutalist_drop',
      catalogColumns: 3,
      showStockCount: true,
      showSku: false,
      buyButtonLabel: 'SIKAT SEKARANG',
      promoBanner: 'DROP TERBATAS · NO RESTOCK SETELAH STOK HABIS',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} // MERCH DROP`,
        heading: `${siteName} — Edisi Terbatas & Koleksi Streetwear`,
        subheading:
          'Visual Neo-Brutalist mencolok dengan garis tebal, kontras harga tajam, dan aksi beli instan yang cocok untuk rilis merch komunitas.',
        ctaLabel: 'CEK KATALOG DROP',
        ctaHref: '#catalog',
        alignment: 'left',
      },
      {
        id: makeBlockId('cat', 2),
        type: 'catalog',
        visible: true,
        eyebrow: 'ACTIVE ITEMS',
        heading: 'Daftar Barang Drop',
        subheading: 'Stok real-time tertera pada setiap kartu produk.',
      },
    ],
  },
  {
    id: 'biz-retro-pricelist',
    service: 'business',
    name: 'Retro Price-List & Voucher',
    category: 'Retro & Daftar Harga',
    styleFamily: 'brutalist_retro',
    tagline:
      'Tabel daftar harga ringkas monospace (SKU · Produk · Kategori · Stok · Harga · Pesan) super cepat untuk voucher digital, pulsa, & B2B.',
    theme: {
      accentHex: '#16A34A',
      surfaceMode: 'dark',
      fontStyle: 'mono',
      borderRadius: 'sharp',
    },
    defaultSettings: {
      layoutStyle: 'retro_mart',
      catalogColumns: 3,
      showStockCount: true,
      showSku: true,
      buyButtonLabel: '[+ ORDER]',
      promoBanner: 'MODE DAFTAR HARGA CEPAT · KLIK [+ ORDER] UNTUK MASUK KERANJANG',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `PRICELIST:// ${hostname}`,
        heading: `${siteName} — Daftar Harga Instan & Produk Digital`,
        subheading:
          'Format tabel ringkas ala katalog klasik dan terminal grosir: semua SKU, stok, dan harga langsung terlihat dalam satu pandangan.',
        ctaLabel: 'Buka Tabel Harga',
        ctaHref: '#catalog',
        alignment: 'left',
      },
      {
        id: makeBlockId('cat', 2),
        type: 'catalog',
        visible: true,
        eyebrow: 'INDEX KATALOG',
        heading: 'Tabel Harga Aktif',
        subheading: 'Saring berdasarkan kategori atau langsung klik tombol pesan di sisi kanan baris.',
      },
    ],
  },
  {
    id: 'biz-split-lookbook',
    service: 'business',
    name: 'Split Lookbook Store',
    category: 'Split-Screen & Katalog',
    styleFamily: 'split',
    tagline:
      'Layar terbelah modern: profil toko, promo, filter kategori & ringkasan keranjang tetap di panel kiri, katalog bergulir di kanan.',
    theme: {
      accentHex: '#0D9488',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'medium',
    },
    defaultSettings: {
      layoutStyle: 'split_lookbook',
      catalogColumns: 2,
      showStockCount: true,
      showSku: true,
      buyButtonLabel: 'Tambah ke Keranjang',
      promoBanner: 'Checkout langsung via QRIS · Pengiriman ke seluruh Indonesia',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Split Store`,
        heading: `${siteName} — Pengalaman Belanja Tanpa Hilang Konteks`,
        subheading:
          'Panel kiri tetap menempel menampilkan nama toko, filter kategori, dan tombol keranjang saat pelanggan menjelajahi produk di sisi kanan.',
        ctaLabel: 'Lihat Produk',
        ctaHref: '#catalog',
        alignment: 'left',
      },
      {
        id: makeBlockId('cat', 2),
        type: 'catalog',
        visible: true,
        eyebrow: 'Etalase',
        heading: 'Semua Produk Tersedia',
        subheading: 'Klik produk untuk menambahkan langsung ke keranjang Anda.',
      },
    ],
  },
];

// =============================================================================
// 3. +8 NEW GO-BLOG TEMPLATES (go-blog.vz.gay -> *.kaca.blog)
// =============================================================================

export const EXTRA_BLOG_TEMPLATES: CreativeBlogTemplate[] = [
  {
    id: 'blog-elementor-mag',
    service: 'blog',
    name: 'Elementor Visual Magazine',
    category: 'Elementor & Majalah',
    styleFamily: 'elementor',
    tagline:
      'Pita tajuk utama lebar (full-bleed) bergaya majalah digital modern dengan artikel sorotan besar dan blok rekomendasi visual.',
    theme: {
      accentHex: '#4F46E5',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'medium',
    },
    defaultSettings: {
      layoutStyle: 'elementor_magazine',
      feedLayout: 'magazine',
      showReadingTime: true,
      showAuthorMeta: true,
      showTags: true,
      showRssButton: true,
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Visual Magazine`,
        heading: `${siteName} — Liputan, Esai & Cerita Pilihan`,
        subheading:
          'Tata letak majalah pita lebar yang memadukan foto sampul kuat, kartu tajuk utama, dan navigasi pembacaan yang jernih.',
        ctaLabel: 'Baca Edisi Terbaru',
        ctaHref: '#blog-feed',
        alignment: 'left',
      },
      {
        id: makeBlockId('feed', 2),
        type: 'blog_feed',
        visible: true,
        eyebrow: 'Sorotan Redaksi',
        heading: 'Artikel Terbaru & Pilihan Editor',
        subheading: 'Artikel terbit otomatis maupun tulisan manual tampil rapi dengan estimasi waktu baca.',
      },
    ],
  },
  {
    id: 'blog-nuxt-dev',
    service: 'blog',
    name: 'Nuxt Dev Engineering Blog',
    category: 'Nuxt & Tech Blog',
    styleFamily: 'nuxt',
    tagline:
      'Blog engineering gelap obsidian dengan gradasi cahaya atas halus, kartu Bento asimetris, tag topik monospace, dan mode baca nyaman.',
    theme: {
      accentHex: '#00DC82',
      surfaceMode: 'dark',
      fontStyle: 'modern',
      borderRadius: 'soft',
    },
    defaultSettings: {
      layoutStyle: 'nuxt_devblog',
      feedLayout: 'magazine',
      showReadingTime: true,
      showAuthorMeta: true,
      showTags: true,
      showRssButton: true,
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Engineering & Changelog`,
        heading: `${siteName} — Catatan Kode, Arsitektur & Rilis`,
        subheading:
          'Tema gelap modern untuk blog developer, catatan riset AI, dan changelog produk dengan tampilan Bento yang tajam.',
        ctaLabel: 'Jelajahi Tulisan',
        ctaHref: '#blog-feed',
        alignment: 'center',
      },
      {
        id: makeBlockId('feed', 2),
        type: 'blog_feed',
        visible: true,
        eyebrow: 'Latest Posts',
        heading: 'Artikel Teknis & Catatan Rilis',
        subheading: 'Dilengkapi umpan RSS 2.0 dan tautan langsung /post/<slug>.',
      },
    ],
  },
  {
    id: 'blog-php-portal',
    service: 'blog',
    name: 'Portal Berita PHP 3-Kolom',
    category: 'PHP & Portal Berita',
    styleFamily: 'php_classic',
    tagline:
      'Portal berita klasik 3-kolom bergaya CMS PHP/WordPress: sidebar kategori/tag kiri, arus berita utama tengah, dan panel Populer + RSS di kanan.',
    theme: {
      accentHex: '#1D4ED8',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'sharp',
    },
    defaultSettings: {
      layoutStyle: 'php_portal_berita',
      feedLayout: 'list',
      showReadingTime: true,
      showAuthorMeta: true,
      showTags: true,
      showRssButton: true,
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `Portal Berita · ${hostname}`,
        heading: `${siteName} — Kanal Berita & Informasi Harian`,
        subheading:
          'Format portal 3-kolom dengan filter topik langsung di kiri, indeks berita kronologis di tengah, dan daftar bacaan terbaru di kanan.',
        ctaLabel: 'Berita Terkini',
        ctaHref: '#blog-feed',
        alignment: 'left',
      },
      {
        id: makeBlockId('feed', 2),
        type: 'blog_feed',
        visible: true,
        eyebrow: 'Arus Berita',
        heading: 'Kabar Terbaru Hari Ini',
        subheading: 'Saring berita berdasarkan tag topik melalui panel kiri.',
      },
    ],
  },
  {
    id: 'blog-koran-broadsheet',
    service: 'blog',
    name: 'Koran Broadsheet Klasik',
    category: 'Koran & Jurnalistik',
    styleFamily: 'editorial_docs',
    tagline:
      'Kepala koran klasik bergaris tipis di atas kertas arsip #FBF9F5, susunan berita 3 tingkat salience, dan huruf awal besar (drop-cap).',
    theme: {
      accentHex: '#18181B',
      surfaceMode: 'light',
      fontStyle: 'editorial',
      borderRadius: 'sharp',
    },
    defaultSettings: {
      layoutStyle: 'koran_broadsheet',
      feedLayout: 'magazine',
      showReadingTime: true,
      showAuthorMeta: true,
      showTags: true,
      showRssButton: true,
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `EDISI DIGITAL · ${hostname}`,
        heading: `${siteName} — Harian Independen & Analisis Mendalam`,
        subheading:
          'Terinspirasi dari koran broadsheet klasik: hierarki tajuk utama jelas, kolom berita rapi, dan ruang baca tenang tanpa gangguan.',
        ctaLabel: 'Buka Halaman Utama',
        ctaHref: '#blog-feed',
        alignment: 'center',
      },
      {
        id: makeBlockId('feed', 2),
        type: 'blog_feed',
        visible: true,
        eyebrow: 'Halaman Depan',
        heading: 'Tajuk Utama & Laporan Khusus',
        subheading: 'Klik artikel untuk membuka mode baca editorial lengkap.',
      },
    ],
  },
  {
    id: 'blog-docs-handbook',
    service: 'blog',
    name: 'Handbook & Serial Docs Sidebar',
    category: 'Dokumentasi & Seri',
    styleFamily: 'editorial_docs',
    tagline:
      'Sidebar daftar seluruh artikel menempel di kiri (sticky) sehingga pembaca bisa berpindah antar bab seri tutorial dengan satu klik.',
    theme: {
      accentHex: '#2563EB',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'medium',
    },
    defaultSettings: {
      layoutStyle: 'docs_handbook',
      feedLayout: 'list',
      showReadingTime: true,
      showAuthorMeta: false,
      showTags: true,
      showRssButton: false,
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `Handbook · ${hostname}`,
        heading: `${siteName} — Buku Panduan & Seri Belajar`,
        subheading:
          'Setiap tulisan yang Anda terbitkan otomatis tersusun sebagai daftar bab di sidebar kiri untuk navigasi belajar berurutan.',
        ctaLabel: 'Mulai Bab Pertama',
        ctaHref: '#blog-feed',
        alignment: 'left',
      },
      {
        id: makeBlockId('feed', 2),
        type: 'blog_feed',
        visible: true,
        eyebrow: 'Daftar Bab',
        heading: 'Indeks Materi & Panduan',
        subheading: 'Klik judul bab di bawah atau langsung dari daftar isi di sebelah kiri.',
      },
    ],
  },
  {
    id: 'blog-neo-zine',
    service: 'blog',
    name: 'Neo-Brutalist Indie Zine',
    category: 'Brutalist & Zine',
    styleFamily: 'brutalist_retro',
    tagline:
      'Gaya zine independen dengan bingkai hitam 2px, offset shadow keras, dan tipografi ekspresif untuk opini, budaya pop, dan esai musik.',
    theme: {
      accentHex: '#7C3AED',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'sharp',
    },
    defaultSettings: {
      layoutStyle: 'neo_brutalist_zine',
      feedLayout: 'grid',
      showReadingTime: true,
      showAuthorMeta: true,
      showTags: true,
      showRssButton: true,
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} // INDIE ZINE`,
        heading: `${siteName} — Opini Tajam, Ulasan & Budaya Pop`,
        subheading:
          'Tata letak kartu Neo-Brutalist penuh karakter yang membuat tiap judul esai terasa seperti sampul terbitan zine cetak.',
        ctaLabel: 'BACA TERBITAN',
        ctaHref: '#blog-feed',
        alignment: 'left',
      },
      {
        id: makeBlockId('feed', 2),
        type: 'blog_feed',
        visible: true,
        eyebrow: 'ISSUE ARCHIVE',
        heading: 'Terbitan & Esai Terbaru',
        subheading: 'Tulisan independen tanpa algoritma pihak ketiga.',
      },
    ],
  },
  {
    id: 'blog-retro-weblog',
    service: 'blog',
    name: 'Retro Weblog / Terminal Journal',
    category: 'Retro & Minimalis',
    styleFamily: 'brutalist_retro',
    tagline:
      'Indeks weblog kronologis YYYY-MM-DD bergaya blog web awal & plaintext journal yang super ringan dan mudah dipindai.',
    theme: {
      accentHex: '#22C55E',
      surfaceMode: 'dark',
      fontStyle: 'mono',
      borderRadius: 'sharp',
    },
    defaultSettings: {
      layoutStyle: 'retro_weblog',
      feedLayout: 'list',
      showReadingTime: true,
      showAuthorMeta: false,
      showTags: true,
      showRssButton: true,
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `weblog://${hostname}/index`,
        heading: `${siteName} — Arsip Catatan Kronologis`,
        subheading:
          'Inspirasi weblog klasik berbasis teks monospace: daftar tanggal, judul langsung, dan pengalaman baca cepat tanpa hiasan berlebih.',
        ctaLabel: 'cat ./posts',
        ctaHref: '#blog-feed',
        alignment: 'left',
      },
      {
        id: makeBlockId('feed', 2),
        type: 'blog_feed',
        visible: true,
        eyebrow: 'CHANGELOG / POSTS',
        heading: 'Indeks Tulisan',
        subheading: 'Diurutkan dari catatan paling baru. Klik judul untuk membaca penuh.',
      },
    ],
  },
  {
    id: 'blog-split-journal',
    service: 'blog',
    name: 'Split-Screen Author Journal',
    category: 'Split-Screen & Jurnal',
    styleFamily: 'split',
    tagline:
      'Panel profil penulis, deskripsi publikasi, filter tag & tautan RSS menempel di sisi kiri, sementara tulisan mengalir lega di kanan.',
    theme: {
      accentHex: '#4338CA',
      surfaceMode: 'light',
      fontStyle: 'editorial',
      borderRadius: 'medium',
    },
    defaultSettings: {
      layoutStyle: 'split_journal',
      feedLayout: 'list',
      showReadingTime: true,
      showAuthorMeta: true,
      showTags: true,
      showRssButton: true,
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Author Journal`,
        heading: `${siteName} — Jurnal Pribadi & Esai Panjang`,
        subheading:
          'Kolom kiri tetap menemani pembaca dengan profil penulis dan filter topik, sementara kolom kanan dirancang lega khusus untuk membaca.',
        ctaLabel: 'Mulai Membaca',
        ctaHref: '#blog-feed',
        alignment: 'left',
      },
      {
        id: makeBlockId('feed', 2),
        type: 'blog_feed',
        visible: true,
        eyebrow: 'Tulisan Terbaru',
        heading: 'Kumpulan Esai & Catatan',
        subheading: 'Tersedia pula dalam format RSS 2.0 untuk pembaca feed favorit Anda.',
      },
    ],
  },
];

/**
 * Computes WCAG 2.1 relative luminance for a 6-digit hex color and returns
 * the optimal high-contrast foreground text hex (`#090D16` for bright accents
 * like Nuxt `#00DC82`, `#FFFFFF` for darker accents like `#2563EB`).
 */
export function getContrastTextHex(hex: string): '#090D16' | '#FFFFFF' {
  const normalized = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) return '#FFFFFF';
  const toLinear = (channel: number): number => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const r = toLinear(Number.parseInt(normalized.slice(0, 2), 16));
  const g = toLinear(Number.parseInt(normalized.slice(2, 4), 16));
  const b = toLinear(Number.parseInt(normalized.slice(4, 6), 16));
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.179 ? '#090D16' : '#FFFFFF';
}

