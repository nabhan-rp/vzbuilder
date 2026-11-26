import type {
  ServiceType,
  SiteBlock,
  SiteProject,
  SiteThemeConfig,
} from './types';

export interface SiteThemePreset {
  id: string;
  name: string;
  description: string;
  theme: SiteThemeConfig;
}

export interface SiteTemplateDefinition {
  id: string;
  service: ServiceType;
  name: string;
  tagline: string;
  category: string;
  theme: SiteThemeConfig;
  buildBlocks: (siteName: string, hostname: string) => SiteBlock[];
}

export const SITE_THEME_PRESETS: readonly SiteThemePreset[] = [
  {
    id: 'cobalt-clean',
    name: 'Cobalt Clean',
    description: 'Terang, modern, aksen biru presisi untuk landing page & SaaS.',
    theme: {
      accentHex: '#2563EB',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'medium',
    },
  },
  {
    id: 'obsidian-studio',
    name: 'Obsidian Studio',
    description: 'Gelap elegan berkontras tinggi untuk kreator & pengembang.',
    theme: {
      accentHex: '#4F46E5',
      surfaceMode: 'dark',
      fontStyle: 'mono',
      borderRadius: 'sharp',
    },
  },
  {
    id: 'emerald-market',
    name: 'Emerald Market',
    description: 'Etalase katalog segar bernuansa hijau zamrud & tombol beli tegas.',
    theme: {
      accentHex: '#0F766E',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'soft',
    },
  },
  {
    id: 'espresso-editorial',
    name: 'Espresso Editorial',
    description: 'Nuansa hangat bergaya majalah cetak untuk publikasi Go-Blog.',
    theme: {
      accentHex: '#B45309',
      surfaceMode: 'light',
      fontStyle: 'editorial',
      borderRadius: 'medium',
    },
  },
  {
    id: 'crimson-journal',
    name: 'Crimson Journal',
    description: 'Gelap editorial dengan aksen merah tua untuk media opini & berita.',
    theme: {
      accentHex: '#BE123C',
      surfaceMode: 'dark',
      fontStyle: 'editorial',
      borderRadius: 'sharp',
    },
  },
  {
    id: 'graphite-minimal',
    name: 'Graphite Minimal',
    description: 'Monokrom bersih tanpa distraksi untuk portofolio & dokumentasi.',
    theme: {
      accentHex: '#0F172A',
      surfaceMode: 'light',
      fontStyle: 'mono',
      borderRadius: 'sharp',
    },
  },
] as const;

export const SITE_TEMPLATES: readonly SiteTemplateDefinition[] = [
  // ======================== VZ WEB BUILDER TEMPLATES ========================
  {
    id: 'builder-agency-launch',
    service: 'builder',
    name: 'Studio & Agensi Kreatif',
    tagline: 'Hero tegas, daftar layanan 3 kolom, paket harga, dan CTA konsultasi.',
    category: 'Agensi & Jasa',
    theme: {
      accentHex: '#2563EB',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'medium',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: 'tpl_hero_agency',
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Studio Digital`,
        heading: `${siteName} membantu brand bertumbuh lebih cepat`,
        subheading:
          'Desain antarmuka, pengembangan web cepat, dan optimasi konversi dalam satu tim berdedikasi.',
        ctaLabel: 'Jadwalkan Diskusi',
        ctaHref: '#pricing',
        secondaryCtaLabel: 'Lihat Layanan',
        alignment: 'left',
      },
      {
        id: 'tpl_feat_agency',
        type: 'features',
        visible: true,
        eyebrow: 'Keunggulan Kami',
        heading: 'Layanan Inti yang Terukur',
        subheading: 'Fokus pada kejelasan struktur, kecepatan muat, dan hasil bisnis nyata.',
        items: [
          {
            id: 'ag_1',
            title: 'Perancangan Identitas & UI',
            description: 'Sistem desain konsisten yang nyaman dibaca di desktop maupun ponsel.',
            meta: '01 · Desain',
          },
          {
            id: 'ag_2',
            title: 'Pengembangan Web Cepat',
            description: 'Arsitektur modern dengan waktu muat singkat dan struktur SEO rapi.',
            meta: '02 · Teknis',
          },
          {
            id: 'ag_3',
            title: 'Dukungan Berkelanjutan',
            description: 'Pembaruan konten rutin dan optimasi halaman tanpa hambatan teknis.',
            meta: '03 · Support',
          },
        ],
      },
      {
        id: 'tpl_price_agency',
        type: 'pricing',
        visible: true,
        eyebrow: 'Investasi Transparan',
        heading: 'Pilihan Paket Kolaborasi',
        items: [
          {
            id: 'pr_1',
            title: 'Paket Landing Page',
            description: 'Cocok untuk peluncuran produk atau profil bisnis cepat dengan 1 halaman penuh.',
            meta: 'Rp 1.500.000',
          },
          {
            id: 'pr_2',
            title: 'Paket Perusahaan',
            description: 'Hingga 5 halaman utama, optimasi SEO, dan integrasi formulir kontak.',
            meta: 'Rp 3.900.000',
          },
          {
            id: 'pr_3',
            title: 'Retainer Bulanan',
            description: 'Pemeliharaan konten, pembaruan fitur berkala, dan prioritas dukungan.',
            meta: 'Rp 2.200.000 / bln',
          },
        ],
      },
      {
        id: 'tpl_cta_agency',
        type: 'cta',
        visible: true,
        eyebrow: 'Mulai Proyek',
        heading: 'Siap membangun situs baru bersama kami?',
        subheading: 'Kirim ringkasan kebutuhan Anda dan terima estimasi dalam 1 hari kerja.',
        ctaLabel: 'Hubungi Tim',
        ctaHref: 'mailto:hello@vz.gay',
        alignment: 'center',
      },
    ],
  },
  {
    id: 'builder-dev-portfolio',
    service: 'builder',
    name: 'Portofolio Kreator & Developer',
    tagline: 'Mode gelap monospaced dengan sorotan karya, tulisan teknis, dan FAQ.',
    category: 'Portofolio',
    theme: {
      accentHex: '#4F46E5',
      surfaceMode: 'dark',
      fontStyle: 'mono',
      borderRadius: 'sharp',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: 'tpl_hero_dev',
        type: 'hero',
        visible: true,
        eyebrow: hostname,
        heading: `Halo, ini ruang karya digital ${siteName}`,
        subheading:
          'Membangun perangkat lunak web, eksperimen desain, dan catatan rekayasa yang terbuka.',
        ctaLabel: 'Lihat Proyek',
        ctaHref: '#features',
        alignment: 'left',
      },
      {
        id: 'tpl_feat_dev',
        type: 'features',
        visible: true,
        eyebrow: 'Karya Pilihan',
        heading: 'Proyek Terbaru',
        items: [
          {
            id: 'dv_1',
            title: 'Aplikasi Web Multi-Tenant',
            description: 'Arsitektur cepat untuk mengelola banyak halaman dalam satu panel terpadu.',
            meta: 'TypeScript · Next.js',
          },
          {
            id: 'dv_2',
            title: 'Sistem Kompresi Media',
            description: 'Konversi gambar otomatis ke WebP dan AVIF langsung di sisi browser.',
            meta: 'Canvas API · Media',
          },
          {
            id: 'dv_3',
            title: 'Alat Otomasi Konten',
            description: 'Penjadwalan terbit artikel dan integrasi tautan pendek otomatis.',
            meta: 'Automation · RSS',
          },
        ],
      },
      {
        id: 'tpl_faq_dev',
        type: 'faq',
        visible: true,
        eyebrow: 'Informasi',
        heading: 'Pertanyaan Umum',
        items: [
          {
            id: 'fq_1',
            title: 'Apakah terbuka untuk proyek freelance atau kolaborasi?',
            description: 'Ya, silakan hubungi melalui email atau tautan kontak di bagian bawah.',
          },
          {
            id: 'fq_2',
            title: 'Teknologi apa yang paling sering digunakan?',
            description: 'TypeScript, React, Next.js, Tailwind CSS, dan layanan web modern.',
          },
        ],
      },
    ],
  },
  {
    id: 'builder-event-community',
    service: 'builder',
    name: 'Komunitas, Event & Bio Hub',
    tagline: 'Tata letak terpusat untuk acara, pendaftaran komunitas, dan testimoni anggota.',
    category: 'Komunitas & Event',
    theme: {
      accentHex: '#0F766E',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'soft',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: 'tpl_hero_evt',
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Komunitas`,
        heading: `Bergabung bersama komunitas ${siteName}`,
        subheading:
          'Diskusi mingguan, lokakarya praktik langsung, dan arsip materi terbuka untuk seluruh anggota.',
        ctaLabel: 'Daftar Gratis',
        ctaHref: '#cta',
        alignment: 'center',
      },
      {
        id: 'tpl_testi_evt',
        type: 'testimonials',
        visible: true,
        eyebrow: 'Cerita Anggota',
        heading: 'Manfaat yang Dirasakan Peserta',
        items: [
          {
            id: 'ts_1',
            title: 'Raka Pratama',
            description: 'Materinya langsung bisa dipraktikkan dan sesama anggota sangat saling membantu.',
            meta: 'Desainer Produk',
          },
          {
            id: 'ts_2',
            title: 'Nadia Kusuma',
            description: 'Dari acara temu rutin ini saya mendapat rekan kolaborasi proyek pertama.',
            meta: 'Pengembang Web',
          },
          {
            id: 'ts_3',
            title: 'Dimas Wijaya',
            description: 'Ringkasan arsipnya rapi sehingga mudah diulang kapan saja.',
            meta: 'Kreator Konten',
          },
        ],
      },
      {
        id: 'tpl_cta_evt',
        type: 'cta',
        visible: true,
        eyebrow: 'Agenda Berikutnya',
        heading: 'Amankan kursi sesi pekan ini',
        subheading: 'Terbuka untuk pemula maupun praktisi tanpa biaya pendaftaran.',
        ctaLabel: 'Konfirmasi Kehadiran',
        ctaHref: '#',
        alignment: 'center',
      },
    ],
  },

  // ======================== VZ BUSINESS MARKETPLACE TEMPLATES ========================
  {
    id: 'biz-kuliner-store',
    service: 'business',
    name: 'Etalase Kuliner & Kopi UMKM',
    tagline: 'Banner toko hangat, katalog menu langsung beli, dan info pengiriman cepat.',
    category: 'Kuliner & F&B',
    theme: {
      accentHex: '#0F766E',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'soft',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: 'tpl_hero_food',
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Etalase Resmi`,
        heading: `${siteName} — Pesan Menu Segar Langsung dari Dapur`,
        subheading:
          'Dibuat segar setiap hari dengan pilihan pembayaran QRIS praktis dan pengiriman instan.',
        ctaLabel: 'Lihat Katalog Menu',
        ctaHref: '#catalog',
        alignment: 'left',
      },
      {
        id: 'tpl_cat_food',
        type: 'catalog',
        visible: true,
        eyebrow: 'Menu Terlaris',
        heading: 'Katalog Produk Pilihan',
        subheading: 'Klik Tambah ke Keranjang untuk langsung memesan lewat checkout QRIS.',
      },
      {
        id: 'tpl_feat_food',
        type: 'features',
        visible: true,
        eyebrow: 'Jaminan Belanja',
        heading: 'Kenapa Belanja di Toko Kami',
        items: [
          {
            id: 'fd_1',
            title: 'Bahan Segar Pilihan',
            description: 'Diproses harian tanpa bahan pengawet berlebih untuk rasa terbaik.',
            meta: 'Kualitas',
          },
          {
            id: 'fd_2',
            title: 'Checkout QRIS Cepat',
            description: 'Pembayaran instan dari semua e-wallet dan mobile banking Indonesia.',
            meta: 'Pembayaran',
          },
          {
            id: 'fd_3',
            title: 'Pengemasan Aman',
            description: 'Segel rapi agar produk tetap terjaga sampai di alamat Anda.',
            meta: 'Pengiriman',
          },
        ],
      },
    ],
  },
  {
    id: 'biz-digital-goods',
    service: 'business',
    name: 'Toko Produk Digital & Lisensi',
    tagline: 'Tampilan gelap premium untuk jual preset, template, e-book, dan akses kursus.',
    category: 'Produk Digital',
    theme: {
      accentHex: '#2563EB',
      surfaceMode: 'dark',
      fontStyle: 'modern',
      borderRadius: 'medium',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: 'tpl_hero_dig',
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Digital Store`,
        heading: `Aset Digital & Template Siap Pakai dari ${siteName}`,
        subheading:
          'Unduh instan setelah pembayaran terkonfirmasi. Cocok untuk kreator, tim desain, dan UMKM.',
        ctaLabel: 'Jelajahi Aset',
        ctaHref: '#catalog',
        alignment: 'left',
      },
      {
        id: 'tpl_cat_dig',
        type: 'catalog',
        visible: true,
        eyebrow: 'Rilis Terbaru',
        heading: 'Katalog Produk Digital',
        subheading: 'Lisensi jelas dengan pembaruan berkala tanpa biaya tersembunyi.',
      },
      {
        id: 'tpl_faq_dig',
        type: 'faq',
        visible: true,
        eyebrow: 'Panduan Pembelian',
        heading: 'Pertanyaan Seputar Lisensi & Unduhan',
        items: [
          {
            id: 'dg_1',
            title: 'Bagaimana cara menerima file setelah checkout?',
            description: 'Tautan unduhan aktif langsung tersedia segera setelah transaksi QRIS berhasil.',
          },
          {
            id: 'dg_2',
            title: 'Apakah boleh dipakai untuk proyek klien?',
            description: 'Ya, setiap produk dilengkapi ringkasan lisensi komersial standar.',
          },
        ],
      },
    ],
  },
  {
    id: 'biz-boutique-fashion',
    service: 'business',
    name: 'Butik & Gaya Hidup Minimalis',
    tagline: 'Tipografi editorial dengan katalog produk rapi dan ulasan pelanggan.',
    category: 'Fashion & Gaya Hidup',
    theme: {
      accentHex: '#B45309',
      surfaceMode: 'light',
      fontStyle: 'editorial',
      borderRadius: 'sharp',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: 'tpl_hero_boutique',
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Koleksi Musiman`,
        heading: `${siteName} — Koleksi Kurasi Berkualitas`,
        subheading:
          'Potongan klasik, bahan nyaman dipakai seharian, diproduksi dalam jumlah terbatas.',
        ctaLabel: 'Belanja Koleksi',
        ctaHref: '#catalog',
        alignment: 'center',
      },
      {
        id: 'tpl_cat_boutique',
        type: 'catalog',
        visible: true,
        eyebrow: 'Koleksi Aktif',
        heading: 'Produk Tersedia',
      },
      {
        id: 'tpl_testi_boutique',
        type: 'testimonials',
        visible: true,
        eyebrow: 'Ulasan Pembeli',
        heading: 'Kesan Pelanggan Kami',
        items: [
          {
            id: 'bt_1',
            title: 'Sinta Larasati',
            description: 'Jahitannya sangat rapi dan pengirimannya cepat sekali.',
            meta: 'Pembeli Terverifikasi',
          },
          {
            id: 'bt_2',
            title: 'Bagas Mahendra',
            description: 'Warna sesuai foto dan bahannya adem dipakai harian.',
            meta: 'Pembeli Terverifikasi',
          },
        ],
      },
    ],
  },

  // ======================== GO-BLOG TEMPLATES ========================
  {
    id: 'blog-editorial-magazine',
    service: 'blog',
    name: 'Majalah & Publikasi Editorial',
    tagline: 'Fokus keterbacaan artikel, arsip RSS 2.0, dan pengantar redaksi yang rapi.',
    category: 'Editorial & Opini',
    theme: {
      accentHex: '#B45309',
      surfaceMode: 'light',
      fontStyle: 'editorial',
      borderRadius: 'medium',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: 'tpl_hero_mag',
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Go-Blog Editorial`,
        heading: `${siteName} — Esai, Catatan & Perspektif`,
        subheading:
          'Publikasi independen dengan tata letak bersih, cepat diakses, dan terindeks rapi di mesin pencari.',
        ctaLabel: 'Baca Artikel Terbaru',
        ctaHref: '#blog-feed',
        secondaryCtaLabel: 'Langganan RSS',
        alignment: 'left',
      },
      {
        id: 'tpl_feed_mag',
        type: 'blog_feed',
        visible: true,
        eyebrow: 'Terbitan Terbaru',
        heading: 'Arsip Artikel',
        subheading: 'Setiap tulisan memiliki tautan permanen dan umpan RSS 2.0 otomatis.',
      },
      {
        id: 'tpl_about_mag',
        type: 'richtext',
        visible: true,
        eyebrow: 'Tentang Publikasi',
        heading: `Mengenal ${siteName}`,
        body: '## Catatan Redaksi\n\nPublikasi ini ditulis untuk membagikan ide, rangkuman riset, dan pengalaman lapangan secara jernih.\n\n- Artikel diterbitkan secara berkala melalui Go-Blog.\n- Tersedia umpan RSS 2.0 bagi pembaca setia.',
      },
    ],
  },
  {
    id: 'blog-tech-notes',
    service: 'blog',
    name: 'Dokumentasi & Tech Blog',
    tagline: 'Mode gelap monospaced ideal untuk tutorial koding, changelog, dan panduan teknis.',
    category: 'Teknologi & Tutorial',
    theme: {
      accentHex: '#2563EB',
      surfaceMode: 'dark',
      fontStyle: 'mono',
      borderRadius: 'sharp',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: 'tpl_hero_tech',
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Engineering Notes`,
        heading: `${siteName} — Catatan Teknis & Panduan`,
        subheading:
          'Tutorial praktis, arsitektur web modern, dan catatan rilis yang disusun ringkas.',
        ctaLabel: 'Mulai Membaca',
        ctaHref: '#blog-feed',
        secondaryCtaLabel: 'Feed RSS 2.0',
        alignment: 'left',
      },
      {
        id: 'tpl_feed_tech',
        type: 'blog_feed',
        visible: true,
        eyebrow: 'Publikasi Teknis',
        heading: 'Daftar Panduan & Artikel',
      },
      {
        id: 'tpl_cta_tech',
        type: 'cta',
        visible: true,
        eyebrow: 'Kontribusi',
        heading: 'Punya topik teknis yang ingin dibahas?',
        subheading: 'Kirim saran topik atau ikuti pembaruan terbaru lewat RSS.',
        ctaLabel: 'Hubungi Penulis',
        ctaHref: 'mailto:hello@vz.gay',
        alignment: 'center',
      },
    ],
  },
  {
    id: 'blog-personal-journal',
    service: 'blog',
    name: 'Jurnal Pribadi Minimalis',
    tagline: 'Ringan, lapang, dan tenang untuk cerita harian, perjalanan, atau ulasan buku.',
    category: 'Jurnal Pribadi',
    theme: {
      accentHex: '#0F172A',
      surfaceMode: 'light',
      fontStyle: 'editorial',
      borderRadius: 'soft',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: 'tpl_hero_jrn',
        type: 'hero',
        visible: true,
        eyebrow: hostname,
        heading: siteName,
        subheading: 'Kumpulan cerita singkat, refleksi, dan dokumentasi perjalanan yang ditulis santai.',
        ctaLabel: 'Lihat Tulisan',
        ctaHref: '#blog-feed',
        alignment: 'center',
      },
      {
        id: 'tpl_feed_jrn',
        type: 'blog_feed',
        visible: true,
        eyebrow: 'Tulisan Pilihan',
        heading: 'Catatan Terbaru',
      },
    ],
  },
] as const;

export function getTemplatesForService(service: ServiceType): SiteTemplateDefinition[] {
  return SITE_TEMPLATES.filter((t) => t.service === service);
}

/**
 * Applies a curated template's layout blocks and theme to an existing site while
 * preserving the site's identity, hostname, posts, products, and settings.
 */
export function applyTemplateToSite(
  site: SiteProject,
  templateId: string
): SiteProject {
  const template = SITE_TEMPLATES.find((t) => t.id === templateId);
  if (!template) return site;

  const stamp = Date.now().toString(36);
  const generatedBlocks = template.buildBlocks(site.name, site.hostname).map((blk, idx) => ({
    ...blk,
    id: `${blk.id}_${stamp}_${idx}`,
    items: blk.items?.map((it, i) => ({ ...it, id: `${it.id}_${stamp}_${i}` })),
  }));

  return {
    ...site,
    templateId: template.id,
    theme: { ...template.theme },
    blocks: generatedBlocks,
  };
}

/**
 * Pure block reordering helper for Drag-and-Drop & accessible button controls.
 */
export function reorderBlocks(
  blocks: SiteBlock[],
  fromIndex: number,
  toIndex: number
): SiteBlock[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= blocks.length ||
    toIndex >= blocks.length
  ) {
    return blocks;
  }
  const next = [...blocks];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

/**
 * Pure block duplication helper placing a deep copy directly below the source block.
 */
export function duplicateBlockAt(
  blocks: SiteBlock[],
  index: number
): { blocks: SiteBlock[]; duplicatedId: string | null } {
  if (index < 0 || index >= blocks.length) {
    return { blocks, duplicatedId: null };
  }
  const source = blocks[index];
  const stamp = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 6);
  const duplicatedId = `blk_${stamp}_${rand}`;
  const clone: SiteBlock = {
    ...source,
    id: duplicatedId,
    heading: `${source.heading} (Salinan)`,
    items: source.items?.map((item, idx) => ({
      ...item,
      id: `it_${stamp}_${idx}_${rand}`,
    })),
  };
  const next = [...blocks];
  next.splice(index + 1, 0, clone);
  return { blocks: next, duplicatedId };
}
