'use client';

import { useState } from 'react';
import {
  Check,
  Eye,
  Layers,
  Monitor,
  Plus,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { DEFAULT_ADVANCED_DESIGN } from '@/lib/templates';
import type { BlockType, Language, SiteBlock, SiteProject } from '@/lib/types';
import { TenantSiteRenderer } from './TenantSiteRenderer';

export interface BlockCatalogMeta {
  type: BlockType;
  labelId: string;
  labelEn: string;
  summaryId: string;
  summaryEn: string;
  structureId: string[];
  structureEn: string[];
  addonOnly?: boolean;
}

export const DEFAULT_LEFT_PANE_WIDTH = 300;
export const DEFAULT_RIGHT_PANE_WIDTH = 310;
export const MIN_LEFT_PANE_WIDTH = 220;
export const MAX_LEFT_PANE_WIDTH = 560;
export const MIN_RIGHT_PANE_WIDTH = 240;
export const MAX_RIGHT_PANE_WIDTH = 560;
export const MIN_CENTER_CANVAS_WIDTH = 320;

export function clampStudioPaneWidth(
  desiredWidth: number,
  side: 'left' | 'right',
  otherSideWidth?: number,
  containerWidth?: number
): number {
  const minW = side === 'left' ? MIN_LEFT_PANE_WIDTH : MIN_RIGHT_PANE_WIDTH;
  let maxW = side === 'left' ? MAX_LEFT_PANE_WIDTH : MAX_RIGHT_PANE_WIDTH;

  if (
    typeof containerWidth === 'number' &&
    containerWidth > 0 &&
    typeof otherSideWidth === 'number' &&
    otherSideWidth > 0
  ) {
    const availableForThisSide = containerWidth - otherSideWidth - MIN_CENTER_CANVAS_WIDTH;
    maxW = Math.max(minW, Math.min(maxW, availableForThisSide));
  }

  if (!Number.isFinite(desiredWidth)) {
    return side === 'left' ? DEFAULT_LEFT_PANE_WIDTH : DEFAULT_RIGHT_PANE_WIDTH;
  }
  return Math.round(Math.min(maxW, Math.max(minW, desiredWidth)));
}

export function resolveAdaptivePaletteGridCols(leftPaneWidth: number): 1 | 2 | 3 {
  if (leftPaneWidth >= 460) return 3;
  if (leftPaneWidth >= 310) return 2;
  return 1;
}

export const BLOCK_CATALOG_DEFINITIONS: readonly BlockCatalogMeta[] = [
  {
    type: 'hero',
    labelId: 'Hero Banner Utama',
    labelEn: 'Hero Banner',
    summaryId: 'Judul utama besar, subjudul, gambar/media, dan tombol aksi CTA.',
    summaryEn: 'Headline, subheading, optional hero media, and primary CTA button.',
    structureId: ['Eyebrow & Judul Utama Besar', 'Subjudul Penjelas', 'Tombol Aksi CTA & Gambar'],
    structureEn: ['Eyebrow & Display Headline', 'Lead Subheading', 'Primary CTA & Hero Media'],
  },
  {
    type: 'features',
    labelId: 'Grid Fitur & Keunggulan',
    labelEn: 'Features Grid',
    summaryId: 'Kartu poin keunggulan produk atau layanan dalam tata letak grid rapi.',
    summaryEn: 'Multi-card feature highlights arranged in a responsive grid.',
    structureId: ['Judul Seksi & Subjudul', 'Kartu Fitur Multi-Kolom', 'Label Meta & Deskripsi'],
    structureEn: ['Section Header', 'Multi-Column Feature Cards', 'Meta Tag & Description'],
  },
  {
    type: 'catalog',
    labelId: 'Katalog Produk & Checkout',
    labelEn: 'Product Catalog',
    summaryId: 'Etalase produk aktif lengkap dengan harga Rupiah, stok, dan keranjang/QRIS.',
    summaryEn: 'Interactive product storefront with IDR pricing, stock badge, and checkout.',
    structureId: ['Filter Kategori Produk', 'Kartu Produk + Harga IDR', 'Tombol Beli / Checkout QRIS'],
    structureEn: ['Category Filter', 'Product Cards + IDR Price', 'Instant Checkout Button'],
  },
  {
    type: 'blog_feed',
    labelId: 'Daftar Artikel Blog (Feed)',
    labelEn: 'Blog Feed',
    summaryId: 'Daftar artikel terbaru lengkap dengan kategori, tanggal baca, dan halaman baca.',
    summaryEn: 'Latest published articles with category filter, reading time, and post view.',
    structureId: ['Pencarian & Filter Kategori', 'Kartu Artikel + Sampul', 'Tautan Baca Selengkapnya'],
    structureEn: ['Search & Category Filter', 'Article Cards + Cover', 'Read Full Article View'],
  },
  {
    type: 'pricing',
    labelId: 'Tabel Paket & Harga',
    labelEn: 'Pricing Plans',
    summaryId: 'Perbandingan paket harga berlangganan atau layanan sekali bayar.',
    summaryEn: 'Side-by-side pricing tiers with nominal tags and feature descriptions.',
    structureId: ['Kartu Paket Harga', 'Nominal Harga Tabular', 'Daftar Manfaat Paket'],
    structureEn: ['Pricing Tier Cards', 'Tabular Price Display', 'Included Benefits'],
  },
  {
    type: 'testimonials',
    labelId: 'Testimoni & Ulasan',
    labelEn: 'Testimonials',
    summaryId: 'Kutipan ulasan pelanggan, pembaca, atau mitra komunitas.',
    summaryEn: 'Customer and reader quotes with author role and attribution.',
    structureId: ['Kutipan Ulasan Pelanggan', 'Nama & Peran Pemberi Ulasan', 'Grid Ulasan Responsif'],
    structureEn: ['Customer Quote', 'Author Name & Role', 'Responsive Review Grid'],
  },
  {
    type: 'faq',
    labelId: 'Tanya Jawab (FAQ Accordion)',
    labelEn: 'FAQ Accordion',
    summaryId: 'Daftar pertanyaan umum yang bisa dibuka-tutup (accordion) secara rapi.',
    summaryEn: 'Expandable question-and-answer items for customer support clarity.',
    structureId: ['Daftar Pertanyaan Umum', 'Jawaban Lengkap Terbuka', 'Tata Letak Bersih'],
    structureEn: ['Question Headers', 'Detailed Answer Body', 'Clean Stack Layout'],
  },
  {
    type: 'cta',
    labelId: 'Panggilan Aksi (Call to Action)',
    labelEn: 'Call to Action',
    summaryId: 'Blok penutup berfokus tinggi dengan tombol konversi atau kontak langsung.',
    summaryEn: 'High-contrast conversion banner with centered headline and CTA button.',
    structureId: ['Banner Fokus Konversi', 'Pesan Ajakan Singkat', 'Tombol CTA Utama'],
    structureEn: ['Focused Conversion Banner', 'Action Prompt', 'Primary Action Button'],
  },
  {
    type: 'richtext',
    labelId: 'Teks Bebas & Markdown',
    labelEn: 'Rich Text / Markdown',
    summaryId: 'Paragraf artikel, pengumuman panjang, atau dokumen berformat Markdown.',
    summaryEn: 'Long-form editorial paragraphs and formatted Markdown body content.',
    structureId: ['Judul Seksi', 'Konten Paragraf / Markdown', 'Tipografi Mudah Dibaca'],
    structureEn: ['Section Heading', 'Rich Paragraph / Markdown', 'Editorial Typography'],
  },
  {
    type: 'custom_header',
    labelId: 'Custom Header & Menu Navigasi',
    labelEn: 'Custom Header & Menu',
    summaryId: 'Baris navigasi dengan pilihan Hamburger (garis 3), Titik 3 (Kebab), dan Dropdown.',
    summaryEn: 'Custom navigation bar supporting Hamburger, 3-Dots Kebab, and Dropdown menus.',
    structureId: ['Logo & Nama Situs', 'Menu Dropdown / Hamburger / Titik 3', 'Tombol CTA Header'],
    structureEn: ['Brand Identity', 'Dropdown / Hamburger / Kebab Menu', 'Header CTA Button'],
  },
  {
    type: 'custom_footer',
    labelId: 'Custom Footer Multi-Kolom',
    labelEn: 'Custom Footer Columns',
    summaryId: 'Footer kustom dengan kolom tautan halaman /$page, kontak, dan hak cipta.',
    summaryEn: 'Multi-column footer with links to /$page subpages and copyright notice.',
    structureId: ['Identitas & Deskripsi Situs', 'Kolom Menu Tautan /$page', 'Baris Hak Cipta'],
    structureEn: ['Site Summary', 'Multi-Column /$page Links', 'Copyright Notice'],
  },
  {
    type: 'page_directory',
    labelId: 'Direktori Halaman /$page',
    labelEn: 'Sub-Page /$page Directory',
    summaryId: 'Kartu indeks otomatis ke seluruh halaman /$page yang diterbitkan di situs ini.',
    summaryEn: 'Automatic directory grid linking to all published /$page subpages.',
    structureId: ['Daftar Otomatis Halaman /$page', 'Badge URL Slug Bersih', 'Navigasi Sekali Klik'],
    structureEn: ['Auto-Synced /$page Cards', 'Clean URL Slug Path', 'One-Click Page Switch'],
  },
  {
    type: 'site_search',
    labelId: 'Kotak Pencarian Situs (Internal Search)',
    labelEn: 'Site Internal Search Box',
    summaryId: 'Widget pencarian internal seperti Blogspot yang mengindeks halaman, blok, artikel, dan produk di subdomain ini saja.',
    summaryEn: 'Dedicated search widget indexing only pages, blocks, blog posts, and products under this subdomain.',
    structureId: ['Kolom Cari Internal Subdomain', 'Filter Halaman / Artikel / Produk', 'Navigasi Hasil Sekali Klik'],
    structureEn: ['Subdomain-Scoped Search Bar', 'Pages / Posts / Products Filter', 'One-Click Result Navigation'],
  },
  {
    type: 'theme_switcher',
    labelId: 'Pengalih Tema (Light / Dark / System)',
    labelEn: 'Theme Switcher (Light / Dark / System)',
    summaryId: 'Blok pengalih tema Terang, Gelap, dan Sistem Perangkat (Segmented, Dropdown, atau Siklus 1-Klik) yang tersinkronisasi per subdomain.',
    summaryEn: 'Visitor Light, Dark, and System theme switcher block (Segmented, Dropdown, or 1-Click Cycle) persisted per subdomain.',
    structureId: ['Pilihan Mode Terang / Gelap / Sistem', '3 Gaya: Segmented, Dropdown & 1-Klik', 'Sinkron Real-Time & Simpan Per Subdomain'],
    structureEn: ['Light / Dark / System Mode Selector', '3 Styles: Segmented, Dropdown & 1-Click', 'Live Sync & Per-Subdomain Persistence'],
  },
  {
    type: 'file_converter',
    labelId: 'Widget VZ Converter (Add-on convert.vz.gay)',
    labelEn: 'VZ Converter Widget (convert.vz.gay Add-on)',
    summaryId: 'Plugin konversi berkas instan (Gambar, CSV/JSON, Markdown, Base64) dari ekosistem convert.vz.gay.',
    summaryEn: 'Plug-and-play file converter add-on powered by the convert.vz.gay ecosystem.',
    structureId: ['Pemilih Format Asal → Tujuan', 'Area Unggah / Input Teks', 'Unduh Hasil Instan'],
    structureEn: ['Source → Target Format Picker', 'File Dropzone / Text Input', 'Instant Download Output'],
    addonOnly: true,
  },
  {
    type: 'flipbook',
    labelId: 'Flipbook 3D & Efek Suara',
    labelEn: '3D Flipbook & Audio',
    summaryId: 'Majalah atau lookbook interaktif dengan animasi balik halaman dan suara kertas.',
    summaryEn: 'Interactive 3D page-turning lookbook with paper audio and fullscreen view.',
    structureId: ['Kanvas Buku 3D Interaktif', 'Tombol Balik Halaman & Audio', 'Mode Layar Penuh'],
    structureEn: ['3D Page-Curl Spread', 'Prev/Next & Paper Sound Toggle', 'Fullscreen Reader'],
  },
  {
    type: 'quiz',
    labelId: 'Kuis Interaktif & Skor Instan',
    labelEn: 'Interactive Quiz',
    summaryId: 'Pertanyaan pilihan ganda dengan pemeriksaan jawaban dan pembahasan otomatis.',
    summaryEn: 'Multiple-choice quiz with instant score calculation and answer explanations.',
    structureId: ['Soal Pilihan Ganda', 'Pemeriksaan Skor Real-Time', 'Pembahasan Jawaban'],
    structureEn: ['Multiple-Choice Questions', 'Instant Score Grader', 'Answer Explanations'],
  },
  {
    type: 'booking',
    labelId: 'Booking Jadwal & Lightbox',
    labelEn: 'Booking & Lightbox',
    summaryId: 'Formulir reservasi tanggal/jam layanan beserta galeri portofolio Lightbox.',
    summaryEn: 'Service package reservation picker with date/time slots and portfolio lightbox.',
    structureId: ['Pilihan Paket & Harga', 'Pemilih Tanggal & Jam Sesi', 'Konfirmasi Reservasi'],
    structureEn: ['Service Tier Selector', 'Date & Time Slot Picker', 'Booking Confirmation'],
  },
  {
    type: 'calendar_downloads',
    labelId: 'Kalender Agenda & Unduhan CDN',
    labelEn: 'Calendar & Downloads',
    summaryId: 'Jadwal kegiatan komunitas dilengkapi berkas unduhan Multi-CDN berlabel ukuran.',
    summaryEn: 'Event schedule paired with downloadable files and file-size metadata.',
    structureId: ['Jadwal Tanggal & Waktu', 'Label Ukuran & Format Berkas', 'Tombol Unduh Langsung'],
    structureEn: ['Event Date & Time', 'File Format & Size Metadata', 'Direct Download Link'],
  },
  {
    type: 'member_card',
    labelId: 'Kartu Member PNG & QR Bio',
    labelEn: 'Member Card & QR Bio',
    summaryId: 'Generator kartu anggota 1040×640 PNG ber-QR code dan nomor seri unik.',
    summaryEn: 'Interactive 1040×640 PNG member ID card generator with QR code and serial.',
    structureId: ['Form Nama, Jabatan & Kota', 'Pratinjau Kartu + QR Code', 'Unduh PNG Resolusi Tinggi'],
    structureEn: ['Member Name & Role Form', 'Live Card + QR Code Canvas', 'High-Res PNG Download'],
  },
  {
    type: 'hybrid_map',
    labelId: 'Peta Pin Hybrid & Atlas',
    labelEn: 'Hybrid Pin Map & Atlas',
    summaryId: 'Peta titik cabang GPS nyata dan denah atlas interaktif untuk komunitas.',
    summaryEn: 'Dual-mode GPS store locator map and interactive community atlas canvas.',
    structureId: ['Kanvas Peta & Titik Pin', 'Sakelar Mode GPS / Denah Atlas', 'Detail Lokasi & Rute'],
    structureEn: ['Interactive Pin Map Canvas', 'GPS / Community Atlas Switch', 'Location Details Card'],
  },
];

export const PUBLIC_BLOCK_CATALOG_DEFINITIONS: readonly BlockCatalogMeta[] =
  BLOCK_CATALOG_DEFINITIONS.filter((item) => !item.addonOnly);

export function filterBlockCatalog(
  rawQuery: string,
  lang: Language,
  includeAddonOnly = false
): BlockCatalogMeta[] {
  const pool = includeAddonOnly ? BLOCK_CATALOG_DEFINITIONS : PUBLIC_BLOCK_CATALOG_DEFINITIONS;
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [...pool];
  return pool.filter((item) => {
    const label = (lang === 'id' ? item.labelId : item.labelEn).toLowerCase();
    const summary = (lang === 'id' ? item.summaryId : item.summaryEn).toLowerCase();
    const altLabel = (lang === 'id' ? item.labelEn : item.labelId).toLowerCase();
    return (
      label.includes(q) ||
      altLabel.includes(q) ||
      summary.includes(q) ||
      item.type.toLowerCase().includes(q)
    );
  });
}

export function getBlockCatalogMeta(type: BlockType): BlockCatalogMeta {
  return (
    BLOCK_CATALOG_DEFINITIONS.find((item) => item.type === type) ?? {
      type,
      labelId: type,
      labelEn: type,
      summaryId: 'Blok konten visual siap pakai.',
      summaryEn: 'Ready-to-use visual content block.',
      structureId: ['Judul Blok', 'Konten Utama'],
      structureEn: ['Block Heading', 'Main Content'],
    }
  );
}

/**
 * Pure deterministic sample block builder so previews can render any block type
 * without mutating the active site.
 */
export function createSamplePreviewBlock(type: BlockType, hostname: string): SiteBlock {
  const id = `preview_blk_${type}`;
  if (type === 'site_search') {
    return {
      id,
      type: 'site_search',
      visible: true,
      eyebrow: 'PENCARIAN INTERNAL SITUS',
      heading: `Cari Konten di ${hostname}`,
      subheading:
        'Temukan halaman, bagian konten, artikel blog, dan produk yang tersedia di situs ini secara instan.',
      searchPlaceholder: `Cari di ${hostname}...`,
      searchIncludePages: true,
      searchIncludePosts: true,
      searchIncludeProducts: true,
    };
  }
  if (type === 'theme_switcher') {
    return {
      id,
      type: 'theme_switcher',
      visible: true,
      eyebrow: 'PREFERENSI TAMPILAN PENGUNJUNG',
      heading: 'Pilih Mode Tampilan Situs',
      subheading:
        'Sesuaikan tema halaman antara Terang, Gelap, atau otomatis mengikuti pengaturan Sistem perangkat Anda.',
      alignment: 'center',
      themeSwitcherStyle: 'segmented',
      themeSwitcherDefaultMode: 'site_default',
      themeSwitcherShowLabels: true,
      themeSwitcherShowSystemHint: true,
    };
  }
  if (type === 'file_converter') {
    return {
      id,
      type: 'file_converter',
      visible: true,
      eyebrow: 'ADD-ON VZ CONVERTER · CONVERT.VZ.GAY',
      heading: 'Konverter Berkas & Utilitas Instan',
      subheading:
        'Konversi Gambar (PNG/JPG/WEBP), CSV↔JSON, Markdown→HTML, Base64, dan SHA-256 langsung di situs Anda.',
      converterMode: 'auto_hybrid',
      converterSourceFormat: 'PNG',
      converterTargetFormat: 'WEBP',
      converterLockPreset: false,
      converterMaxFileMb: 25,
    };
  }
  if (type === 'custom_header') {
    return {
      id,
      type: 'custom_header',
      visible: true,
      eyebrow: 'CUSTOM HEADER & MENU',
      heading: hostname,
      subheading: 'Navigasi kustom dengan Hamburger, Titik 3, dan Dropdown',
      navStyle: 'hybrid_responsive',
      mobileTriggerStyle: 'both',
      ctaLabel: 'Hubungi Kami',
      ctaHref: '#cta',
    };
  }
  if (type === 'custom_footer') {
    return {
      id,
      type: 'custom_footer',
      visible: true,
      eyebrow: 'CUSTOM FOOTER',
      heading: hostname,
      subheading: 'Footer multi-kolom dengan tautan cepat ke seluruh halaman /$page.',
      body: `© 2026 ${hostname}`,
    };
  }
  if (type === 'page_directory') {
    return {
      id,
      type: 'page_directory',
      visible: true,
      eyebrow: 'DIREKTORI HALAMAN',
      heading: 'Jelajahi Semua Halaman & Layanan',
      subheading: 'Akses cepat ke seluruh halaman multi-slug /$page yang tersedia di situs ini.',
    };
  }
  if (type === 'flipbook') {
    return {
      id,
      type: 'flipbook',
      visible: true,
      eyebrow: 'KATALOG INTERAKTIF 3D',
      heading: 'Lookbook & Katalog Edisi Pilihan',
      subheading: 'Balik halaman secara interaktif lengkap dengan efek suara kertas.',
      flipbookTransition: 'curl',
      flipbookSoundEffect: 'paper-crisp',
      items: [
        {
          id: 'prev_fb_1',
          title: 'Halaman 01 — Sampul & Pengantar',
          description: `Selamat datang di katalog digital interaktif ${hostname}.`,
          meta: 'HALAMAN 01',
        },
        {
          id: 'prev_fb_2',
          title: 'Halaman 02 — Sorotan Koleksi Utama',
          description: 'Rincian spesifikasi, cerita karya, dan daftar layanan unggulan.',
          meta: 'HALAMAN 02',
        },
      ],
    };
  }
  if (type === 'quiz') {
    return {
      id,
      type: 'quiz',
      visible: true,
      eyebrow: 'KUIS INTERAKTIF',
      heading: 'Uji Pemahaman & Kuis Singkat',
      subheading: 'Jawab pertanyaan pilihan ganda di bawah ini untuk melihat skor instan.',
      items: [
        {
          id: 'prev_qz_1',
          title: 'Apa keunggulan utama publikasi situs di ekosistem VZ Builder?',
          description: 'Setiap situs langsung aktif di wildcard domain dengan SSL dan CDN.',
          meta: '10 Poin',
          options: [
            'Subdomain wildcard instan + SSL otomatis',
            'Harus sewa server fisik sendiri',
            'Tidak mendukung perangkat mobile',
          ],
          correctIndex: 0,
          explanation: 'Semua situs mendapatkan subdomain wildcard dengan SSL otomatis.',
        },
      ],
    };
  }
  if (type === 'booking') {
    return {
      id,
      type: 'booking',
      visible: true,
      eyebrow: 'RESERVASI & PORTOFOLIO',
      heading: 'Booking Jadwal Sesi & Galeri Lightbox',
      subheading: 'Pilih paket layanan dan tentukan tanggal serta jam kedatangan.',
      items: [
        {
          id: 'prev_bk_1',
          title: 'Paket Sesi Eksklusif Studio (2 Jam)',
          description: 'Termasuk konsultasi konsep dan 25 file hasil olah resolusi tinggi.',
          meta: 'Rp 750.000',
        },
      ],
    };
  }
  if (type === 'calendar_downloads') {
    return {
      id,
      type: 'calendar_downloads',
      visible: true,
      eyebrow: 'AGENDA & PUSAT UNDUHAN',
      heading: 'Kalender Kegiatan & Berkas Resmi',
      subheading: 'Jadwal kegiatan terbaru beserta dokumen panduan resmi.',
      items: [
        {
          id: 'prev_cd_1',
          title: 'Rilis Katalog & Sesi Live Q&A',
          description: 'Paparan pembaruan layanan dan panduan teknis bersama komunitas.',
          meta: '2026-12-15 · 19:00 WIB',
          cdnProvider: 'cloudflare_r2',
          fileSizeLabel: 'PDF · 2.4 MB',
          downloadUrl: '#unduh-panduan',
        },
      ],
    };
  }
  if (type === 'member_card') {
    return {
      id,
      type: 'member_card',
      visible: true,
      eyebrow: 'STUDIO KARTU MEMBER & QR LINK-IN-BIO',
      heading: 'Cetak Kartu Identitas Komunitas & Member (1040×640 PNG)',
      subheading: 'Isi nama, jabatan, dan tautan Link-in-Bio untuk mengunduh kartu member PNG.',
      memberCardPrefix: 'JMK-ID',
      memberCardDefaultRole: 'Warga Kehormatan & Kreator',
    };
  }
  if (type === 'hybrid_map') {
    return {
      id,
      type: 'hybrid_map',
      visible: true,
      eyebrow: 'PETA PIN INTERAKTIF HYBRID',
      heading: 'Peta Lokasi Layanan & Atlas Denah Komunitas',
      subheading: 'Beralih antara peta koordinat GPS lokasi cabang dan denah atlas interaktif.',
      mapMode: 'store_locator',
      items: [
        {
          id: 'prev_mp_1',
          title: `Pos Utama ${hostname}`,
          meta: 'Store Locator · Cabang Pusat',
          description: 'Titik layanan utama yang siap dikunjungi beserta tautan rute peta.',
          pinLat: -7.406,
          pinLng: 111.446,
          pinXPercent: 35,
          pinYPercent: 45,
          pinCategory: 'Pusat Layanan',
        },
      ],
    };
  }

  return {
    id,
    type,
    visible: true,
    eyebrow: type.toUpperCase(),
    heading:
      type === 'hero'
        ? 'Judul Utama Halaman Anda'
        : type === 'faq'
          ? 'Pertanyaan yang Sering Diajukan'
          : type === 'pricing'
            ? 'Pilihan Paket Transparan'
            : type === 'testimonials'
              ? 'Kata Pelanggan & Pembaca'
              : type === 'catalog'
                ? 'Katalog Produk Pilihan'
                : type === 'blog_feed'
                  ? 'Artikel & Pembaruan Terbaru'
                  : 'Bagian Konten Baru',
    subheading: 'Pratinjau bagaimana blok ini akan tampil saat ditempel ke halaman situs Anda.',
    ctaLabel: type === 'hero' || type === 'cta' ? 'Mulai Sekarang' : undefined,
    ctaHref: type === 'hero' || type === 'cta' ? '#' : undefined,
    body:
      type === 'richtext'
        ? 'Blok teks kaya & Markdown ini mendukung paragraf, daftar poin, subjudul, dan kutipan editorial dengan kontras baca yang nyaman.'
        : undefined,
    alignment: type === 'cta' ? 'center' : 'left',
    items:
      type === 'features' ||
      type === 'pricing' ||
      type === 'faq' ||
      type === 'testimonials'
        ? [
            {
              id: 'prev_it_1',
              title:
                type === 'faq'
                  ? 'Bagaimana cara kerja blok ini di situs saya?'
                  : type === 'testimonials'
                    ? 'Alya Nurhaliza'
                    : 'Keunggulan Pertama',
              description:
                type === 'faq'
                  ? `Setiap perubahan pada blok langsung tampil di ${hostname} secara real-time.`
                  : 'Deskripsi ringkas poin utama atau fitur layanan unggulan Anda.',
              meta:
                type === 'pricing'
                  ? 'Rp 99.000'
                  : type === 'testimonials'
                    ? 'Pelanggan'
                    : 'Unggulan',
            },
            {
              id: 'prev_it_2',
              title:
                type === 'faq'
                  ? 'Apakah bisa dikustomisasi dari Inspektor?'
                  : type === 'testimonials'
                    ? 'Rendra Saputra'
                    : 'Keunggulan Kedua',
              description:
                type === 'faq'
                  ? 'Tentu, seluruh judul, warna aksen, daftar item, dan tombol CTA dapat diubah bebas.'
                  : 'Penjelasan tambahan yang ringkas, jelas, dan responsif di mobile maupun desktop.',
              meta:
                type === 'pricing'
                  ? 'Rp 249.000'
                  : type === 'testimonials'
                    ? 'Kreator'
                    : 'Cepat',
            },
          ]
        : undefined,
  };
}

/**
 * Tailored visual schematic wireframe + live themed mini-preview for each block type.
 */
export function BlockWireframeSchematic({
  type,
  site,
}: {
  type: BlockType;
  site: SiteProject;
}) {
  const accent = site.theme.accentHex || '#2563EB';
  const isDark = site.theme.surfaceMode === 'dark';
  const surfaceBg = isDark ? 'bg-[#0D1017] border-[#252B3B] text-white' : 'bg-white border-slate-200 text-slate-900';
  const mutedCard = isDark ? 'bg-[#161B26] border-[#262E3F]' : 'bg-slate-50 border-slate-200/80';
  const sample = createSamplePreviewBlock(type, site.hostname);

  return (
    <div className={`rounded-xl border p-3 shadow-xs transition-colors ${surfaceBg}`}>
      {/* Top Preview Chrome Bar */}
      <div className="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b border-slate-200/70 dark:border-[#232836]">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ backgroundColor: accent }}
          />
          <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 truncate">
            {site.hostname} · [{type}]
          </span>
        </div>
        <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500 shrink-0">
          {isDark ? 'Mode Gelap' : 'Mode Terang'}
        </span>
      </div>

      {/* Block-Specific Visual Schematic Preview */}
      {type === 'hero' && (
        <div className="space-y-2">
          <div className="text-[9px] font-mono uppercase tracking-wider" style={{ color: accent }}>
            {sample.eyebrow}
          </div>
          <div className="text-sm font-bold leading-tight">{sample.heading}</div>
          <div className="text-[11px] opacity-75 leading-snug">{sample.subheading}</div>
          <div className="pt-1 flex items-center gap-2">
            <span
              className="px-2.5 py-1 rounded-md text-[10px] font-semibold text-white"
              style={{ backgroundColor: accent }}
            >
              {sample.ctaLabel}
            </span>
            <span className="text-[10px] opacity-60">→ #cta</span>
          </div>
        </div>
      )}

      {type === 'custom_header' && (
        <div className="space-y-2">
          <div className={`p-2 rounded-lg border flex items-center justify-between gap-2 ${mutedCard}`}>
            <div className="flex items-center gap-1.5">
              <span
                className="w-5 h-5 rounded-md text-[10px] font-bold text-white inline-flex items-center justify-center"
                style={{ backgroundColor: accent }}
              >
                {site.name.slice(0, 1).toUpperCase()}
              </span>
              <span className="text-xs font-bold truncate max-w-[90px]">{site.name}</span>
            </div>
            <div className="flex items-center gap-1.5 text-[10px] opacity-80">
              <span>Beranda</span>
              <span>·</span>
              <span>Layanan ▾</span>
            </div>
            <div className="flex items-center gap-1">
              <span
                className="px-1.5 py-0.5 rounded text-[9px] font-semibold text-white"
                style={{ backgroundColor: accent }}
              >
                ☰ / ⋮
              </span>
            </div>
          </div>
          <p className="text-[10px] opacity-70 leading-snug">
            Mendukung Hamburger (Garis 3), Kebab (Titik 3), dan Sub-menu Dropdown bertingkat.
          </p>
        </div>
      )}

      {type === 'custom_footer' && (
        <div className={`p-2.5 rounded-lg border space-y-2 ${mutedCard}`}>
          <div className="grid grid-cols-3 gap-2 text-[10px]">
            <div>
              <div className="font-bold mb-1">{site.name}</div>
              <div className="opacity-65 text-[9px] leading-tight">Portal resmi & navigasi cepat</div>
            </div>
            <div>
              <div className="font-semibold mb-1" style={{ color: accent }}>
                Halaman
              </div>
              <div className="opacity-75 text-[9px] space-y-0.5">
                <div>/tentang</div>
                <div>/layanan</div>
              </div>
            </div>
            <div>
              <div className="font-semibold mb-1" style={{ color: accent }}>
                Kontak
              </div>
              <div className="opacity-75 text-[9px] space-y-0.5">
                <div>/kontak</div>
                <div>RSS / Sitemap</div>
              </div>
            </div>
          </div>
          <div className="pt-1.5 border-t border-slate-200/60 dark:border-slate-700/60 text-[9px] opacity-60">
            © 2026 {site.hostname}
          </div>
        </div>
      )}

      {type === 'site_search' && (
        <div className="space-y-2">
          <div className="text-xs font-bold">{sample.heading}</div>
          <div className={`px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2 ${mutedCard}`}>
            <span className="text-[10px] opacity-65">🔍 Cari di {site.hostname}...</span>
            <span
              className="px-2 py-0.5 rounded text-[9px] font-semibold text-white"
              style={{ backgroundColor: accent }}
            >
              Cari
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[9px] opacity-75">
            <span>Semua</span>
            <span>·</span>
            <span>Halaman /$page</span>
            <span>·</span>
            <span>Artikel</span>
            <span>·</span>
            <span>Produk</span>
          </div>
        </div>
      )}

      {type === 'theme_switcher' && (
        <div className="space-y-2">
          <div className="text-xs font-bold">{sample.heading}</div>
          <div className={`p-1 rounded-lg border inline-flex items-center gap-1 ${mutedCard}`}>
            <span
              className="px-2 py-1 rounded text-[9px] font-semibold text-white whitespace-nowrap"
              style={{ backgroundColor: accent }}
            >
              ☀ Terang
            </span>
            <span className="px-2 py-1 rounded text-[9px] opacity-80 whitespace-nowrap">
              ☾ Gelap
            </span>
            <span className="px-2 py-1 rounded text-[9px] opacity-80 whitespace-nowrap">
              💻 Sistem
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[9px] opacity-75">
            <span>Segmented</span>
            <span>·</span>
            <span>Dropdown</span>
            <span>·</span>
            <span>Siklus 1-Klik</span>
          </div>
        </div>
      )}

      {type === 'file_converter' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold">{sample.heading}</span>
            <span
              className="px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold text-white"
              style={{ backgroundColor: accent }}
            >
              convert.vz.gay
            </span>
          </div>
          <div className={`p-2.5 rounded-lg border border-dashed text-center space-y-1 ${mutedCard}`}>
            <div className="text-[11px] font-semibold">
              Tarik &amp; Lepas Berkas atau Tempel Data
            </div>
            <div className="text-[9px] opacity-70">
              Gambar (PNG/JPG/WEBP) · CSV↔JSON · Markdown→HTML · Base64 · SHA-256
            </div>
          </div>
        </div>
      )}

      {type === 'page_directory' && (
        <div className="space-y-2">
          <div className="text-xs font-bold">{sample.heading}</div>
          <div className="grid grid-cols-2 gap-1.5">
            {((site.pages ?? []).length > 0
              ? (site.pages ?? []).slice(0, 4).map((p) => ({ slug: p.slug, title: p.title }))
              : [
                  { slug: 'tentang', title: 'Tentang Kami' },
                  { slug: 'layanan', title: 'Layanan Utama' },
                  { slug: 'kontak', title: 'Hubungi Kami' },
                  { slug: 'konverter', title: 'Alat Konverter' },
                ]
            ).map((pg) => (
              <div key={pg.slug} className={`p-1.5 rounded border ${mutedCard}`}>
                <div className="font-mono text-[9px]" style={{ color: accent }}>
                  /{pg.slug}
                </div>
                <div className="text-[10px] font-semibold leading-tight mt-0.5">{pg.title}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {(type === 'features' ||
        type === 'pricing' ||
        type === 'testimonials' ||
        type === 'catalog' ||
        type === 'blog_feed') && (
        <div className="space-y-2">
          <div className="text-xs font-bold">{sample.heading}</div>
          <div className="grid grid-cols-2 gap-1.5">
            {(sample.items ?? [
              { id: '1', title: 'Item Pilihan 01', description: 'Ringkasan konten kartu pertama.', meta: 'Rp 95.000' },
              { id: '2', title: 'Item Pilihan 02', description: 'Ringkasan konten kartu kedua.', meta: 'Rp 145.000' },
            ]).map((it) => (
              <div key={it.id} className={`p-2 rounded-lg border space-y-1 ${mutedCard}`}>
                {it.meta && (
                  <div className="font-mono text-[9px] font-semibold" style={{ color: accent }}>
                    {it.meta}
                  </div>
                )}
                <div className="text-[11px] font-bold leading-snug">{it.title}</div>
                <div className="text-[9px] opacity-75 leading-snug line-clamp-2">
                  {it.description}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {(type === 'faq' ||
        type === 'cta' ||
        type === 'richtext' ||
        type === 'flipbook' ||
        type === 'quiz' ||
        type === 'booking' ||
        type === 'calendar_downloads' ||
        type === 'member_card' ||
        type === 'hybrid_map') && (
        <div className="space-y-2">
          <div className="text-[9px] font-mono uppercase tracking-wider" style={{ color: accent }}>
            {sample.eyebrow}
          </div>
          <div className="text-xs font-bold leading-snug">{sample.heading}</div>
          <div className="text-[10px] opacity-75 leading-snug">{sample.subheading}</div>
          {sample.items && sample.items.length > 0 && (
            <div className={`p-2 rounded-lg border space-y-1 ${mutedCard}`}>
              <div className="text-[10px] font-semibold">{sample.items[0].title}</div>
              <div className="text-[9px] opacity-75 leading-snug">
                {sample.items[0].description}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Floating Hover Popover anchored outside the sidebar scroll container so it is NEVER clipped.
 */
export function BlockHoverPreviewPopover({
  lang,
  type,
  site,
  anchorTop,
  anchorLeft,
  onInsertBlock,
  onOpenFullPreview,
  onMouseEnter,
  onMouseLeave,
}: {
  lang: Language;
  type: BlockType;
  site: SiteProject;
  anchorTop: number;
  anchorLeft: number;
  onInsertBlock: (type: BlockType) => void;
  onOpenFullPreview: (type: BlockType) => void;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
}) {
  const meta = getBlockCatalogMeta(type);
  const title = lang === 'id' ? meta.labelId : meta.labelEn;
  const summary = lang === 'id' ? meta.summaryId : meta.summaryEn;
  const structure = lang === 'id' ? meta.structureId : meta.structureEn;

  // Keep popover vertically inside viewport bounds
  const safeTop = Math.max(64, Math.min(anchorTop, typeof window !== 'undefined' ? window.innerHeight - 380 : 320));

  return (
    <div
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      style={{
        top: `${safeTop}px`,
        left: `${Math.max(220, anchorLeft)}px`,
      }}
      className="hidden lg:block fixed z-50 w-[350px] rounded-2xl border border-slate-200 dark:border-[#2A303E] bg-white/98 dark:bg-[#13161C]/98 backdrop-blur-md shadow-2xl p-3.5 space-y-3 animate-in fade-in duration-150"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-[10px] font-mono uppercase tracking-wider text-blue-600 dark:text-blue-400">
            {lang === 'id' ? 'PRATINJAU BLOK · SIAP TEMPEL' : 'BLOCK PREVIEW · READY TO INSERT'}
          </div>
          <h4 className="text-xs font-bold text-slate-900 dark:text-white leading-snug mt-0.5">
            {title}
          </h4>
        </div>
        <button
          type="button"
          onClick={() => onOpenFullPreview(type)}
          className="px-2 py-1 rounded-md border border-slate-200 dark:border-[#2A303E] text-[10px] font-semibold text-slate-700 dark:text-slate-200 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 inline-flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <Eye className="w-3 h-3" />
          <span>{lang === 'id' ? 'Layar Penuh' : 'Full Preview'}</span>
        </button>
      </div>

      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
        {summary}
      </p>

      {/* Live site-themed schematic wireframe */}
      <BlockWireframeSchematic type={type} site={site} />

      {/* Included elements list */}
      <div className="space-y-1">
        <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
          {lang === 'id' ? 'Komponen di dalam blok ini:' : 'Included in this block:'}
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-700 dark:text-slate-300">
          {structure.map((point, idx) => (
            <span key={point} className="inline-flex items-center gap-1">
              {idx > 0 && <span className="text-slate-400">·</span>}
              <Check className="w-3 h-3 text-emerald-500 shrink-0" />
              <span>{point}</span>
            </span>
          ))}
        </div>
      </div>

      <div className="pt-2 border-t border-slate-100 dark:border-[#232732] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onOpenFullPreview(type)}
          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1A1F2B] inline-flex items-center gap-1 cursor-pointer"
        >
          <Eye className="w-3.5 h-3.5" />
          <span>{lang === 'id' ? 'Pratinjau Interaktif' : 'Interactive Preview'}</span>
        </button>
        <button
          type="button"
          onClick={() => onInsertBlock(type)}
          className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shadow-xs"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{lang === 'id' ? 'Tempel Blok' : 'Insert Block'}</span>
        </button>
      </div>
    </div>
  );
}

/**
 * Full 1:1 Live Rendered Block Preview Modal using TenantSiteRenderer so the user
 * can see and test how the block looks on Desktop & Mobile before placing it.
 */
export function BlockLivePreviewModal({
  lang,
  initialType,
  site,
  activePageLabel,
  onClose,
  onInsertBlock,
}: {
  lang: Language;
  initialType: BlockType;
  site: SiteProject;
  activePageLabel: string;
  onClose: () => void;
  onInsertBlock: (type: BlockType) => void;
}) {
  const [selectedType, setSelectedType] = useState<BlockType>(initialType);
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');

  const meta = getBlockCatalogMeta(selectedType);
  const sampleBlock = createSamplePreviewBlock(selectedType, site.hostname);

  // Build an isolated single-block preview site preserving the user's active theme & brand
  const isolatedPreviewSite: SiteProject = {
    ...site,
    blocks: [sampleBlock],
    advancedDesign: {
      ...(site.advancedDesign ?? DEFAULT_ADVANCED_DESIGN),
      showSiteHeader: false,
      showSiteFooter: false,
    },
    customCode: undefined,
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'id' ? 'Pratinjau Blok Visual' : 'Visual Block Preview'}
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
    >
      <div className="w-full max-w-5xl max-h-[90vh] rounded-2xl border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] shadow-2xl flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-[#232732] flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-[#0D1017]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-600/10 text-blue-600 dark:text-blue-400 inline-flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-mono text-blue-600 dark:text-blue-400">
                {lang === 'id'
                  ? `PRATINJAU BLOK 1:1 · Target: ${activePageLabel}`
                  : `1:1 BLOCK PREVIEW · Target: ${activePageLabel}`}
              </div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {lang === 'id' ? meta.labelId : meta.labelEn}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Viewport Switcher */}
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-[#181C26]">
              <button
                type="button"
                onClick={() => setPreviewViewport('desktop')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                  previewViewport === 'desktop'
                    ? 'bg-white dark:bg-[#232938] text-blue-600 dark:text-blue-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>Desktop</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewViewport('mobile')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                  previewViewport === 'mobile'
                    ? 'bg-white dark:bg-[#232938] text-blue-600 dark:text-blue-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Mobile</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                onInsertBlock(selectedType);
                onClose();
              }}
              className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                {lang === 'id'
                  ? `Tempel ke ${activePageLabel}`
                  : `Insert into ${activePageLabel}`}
              </span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau blok"
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-[#1E2330] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body: Left Block Switcher + Right 1:1 Rendered Block Preview */}
        <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
          {/* Left Quick Catalog Switcher */}
          <div className="w-full md:w-[250px] shrink-0 border-b md:border-b-0 md:border-r border-slate-200 dark:border-[#232732] bg-slate-50/50 dark:bg-[#0F1219] overflow-y-auto p-3 space-y-1.5 max-h-[180px] md:max-h-none">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-1 pb-1">
              {lang === 'id'
                ? `Semua Jenis Blok (${PUBLIC_BLOCK_CATALOG_DEFINITIONS.length})`
                : `All Block Types (${PUBLIC_BLOCK_CATALOG_DEFINITIONS.length})`}
            </div>
            {PUBLIC_BLOCK_CATALOG_DEFINITIONS.map((item) => {
              const active = item.type === selectedType;
              return (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => setSelectedType(item.type)}
                  className={`w-full text-left px-2.5 py-2 rounded-lg border text-xs transition-colors cursor-pointer ${
                    active
                      ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300 font-semibold'
                      : 'border-transparent hover:bg-white dark:hover:bg-[#171B24] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <div className="leading-snug break-words">
                    {lang === 'id' ? item.labelId : item.labelEn}
                  </div>
                  <div className="text-[10px] font-mono opacity-65 mt-0.5">[{item.type}]</div>
                </button>
              );
            })}
          </div>

          {/* Right Live Block Canvas */}
          <div className="flex-1 min-w-0 overflow-y-auto bg-slate-100 dark:bg-[#080A0E] p-4 sm:p-6 space-y-4">
            <div className="max-w-3xl mx-auto rounded-xl border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                  <span>{lang === 'id' ? meta.labelId : meta.labelEn}</span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-snug">
                  {lang === 'id' ? meta.summaryId : meta.summaryEn}
                </p>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0 font-mono">
                Tema: {site.theme.accentHex} · {site.theme.surfaceMode}
              </div>
            </div>

            <div
              className={`mx-auto transition-all duration-150 ${
                previewViewport === 'mobile' ? 'max-w-[390px]' : 'max-w-3xl'
              } rounded-2xl border border-slate-200 dark:border-[#232732] overflow-hidden shadow-md bg-white dark:bg-[#13161C]`}
            >
              <TenantSiteRenderer
                site={isolatedPreviewSite}
                compactFrame
                forcedViewport={previewViewport}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
