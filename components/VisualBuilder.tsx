'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BarChart3,
  Code2,
  Copy,
  CreditCard,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  GripVertical,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  Link2,
  Lock,
  Megaphone,
  Monitor,
  Pencil,
  Plus,
  Puzzle,
  Search,
  Settings,
  ShoppingBag,
  SlidersHorizontal,
  Smartphone,
  Tablet,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { mergeRemoteSiteSnapshot } from '@/lib/collabSync';
import {
  evaluateBlogPostQuota,
  getAllowedDomainsForService,
  getEffectiveBlogLimitConfig,
  sanitizeSlug,
} from '@/lib/domainRules';
import {
  computeBlogPostStoreSignature,
  computeProductStoreSignature,
  createEmptyBlogDraftForm,
  createEmptyProductDraftForm,
  populateBlogDraftFormFromPost,
  populateProductDraftFormFromStore,
  resolveBlogDraftEditorSync,
  resolveProductEditorSync,
  type BlogDraftFormState,
  type ProductDraftFormState,
} from '@/lib/editorDraftSync';
import { ensureUniquePostSlug } from '@/lib/safeMarkdown';
import {
  DEFAULT_ADVANCED_DESIGN,
  duplicateBlockAt,
  reorderBlocks,
  resolveSiteCreationMode,
} from '@/lib/templates';
import type {
  BlockType,
  BlogPost,
  CollabParticipantPresence,
  FloatingThemeSwitcherPosition,
  Language,
  MarketplaceProduct,
  MediaFolder,
  SandboxInspectedElement,
  SiteBlock,
  SiteMediaAsset,
  SiteProject,
  SiteStatus,
  StorageUsageSummary,
  ThemeSwitcherDefaultMode,
  ThemeSwitcherUiStyle,
  WildcardRootDomain,
} from '@/lib/types';
import { CodeStudioPanel, type SandboxConsoleEntry } from './CodeStudioPanel';
import { CollabShareModal } from './CollabShareModal';
import { CustomDomainsPanel } from './CustomDomainsPanel';
import { DevToolsDrawer } from './DevToolsDrawer';
import { MediaLibraryPanel } from './MediaLibraryPanel';
import { MultiModeTextEditor } from './MultiModeTextEditor';
import { SeoConfigPanel } from './SeoConfigPanel';
import type { ShortlinkModalTarget } from './ShortlinkModal';
import { SiteAddonsPanel } from './SiteAddonsPanel';
import { SiteAdsPanel } from './SiteAdsPanel';
import { SiteAnalyticsPanel } from './SiteAnalyticsPanel';
import { SiteOwnershipTransferPanel } from './SiteOwnershipTransferPanel';
import { SitePaymentPanel } from './SitePaymentPanel';
import { SubdomainAvailabilityStatus } from './SubdomainAvailabilityStatus';
import {
  BlockHoverPreviewPopover,
  BlockLivePreviewModal,
  clampStudioPaneWidth,
  DEFAULT_LEFT_PANE_WIDTH,
  DEFAULT_RIGHT_PANE_WIDTH,
  filterBlockCatalog,
  getBlockCatalogMeta,
  resolveAdaptivePaletteGridCols,
} from './BlockPreviewStudio';
import { PageManagerBar } from './PageManagerBar';
import { TemplatesThemesPanel } from './TemplatesThemesPanel';
import { TenantSiteRenderer } from './TenantSiteRenderer';

function getCurrentTimestampMs(): number {
  return Date.now();
}

function generateFallbackSku(): string {
  return `SKU-${Math.floor(100 + Math.random() * 899)}`;
}

interface VisualBuilderProps {
  lang: Language;
  site: SiteProject;
  media: SiteMediaAsset[];
  sharedWithMe?: SiteMediaAsset[];
  storageSummary?: StorageUsageSummary;
  folders: MediaFolder[];
  actorEmail?: string;
  mediaSessionVersion?: number;
  onRetryMediaSession?: () => Promise<boolean>;
  getAuthHeaders?: () => Promise<Record<string, string>>;
  onCreateCowSnapshot?: (site: SiteProject, summary: string) => Promise<boolean>;
  onOpenRecycleBin?: () => void;
  onMediaUploaded: (asset: SiteMediaAsset) => void;
  onMediaUpdated: (asset: SiteMediaAsset) => void;
  onMediaDeleted: (mediaId: string) => void;
  onFoldersChanged: (folders: MediaFolder[]) => void;
  onFolderDeleted?: (payload: {
    deletedFolderPath: string;
    folders: MediaFolder[];
    removedFolderIds: string[];
    trashedAssetIds: string[];
  }) => void;
  onChangeSite: (updated: SiteProject) => void;
  onSaveSite: (
    updated: SiteProject,
    targetStatus?: SiteStatus,
    collabClientId?: string
  ) => Promise<boolean>;
  onSchedulePost: (site: SiteProject, title: string, content: string, isProduct: boolean) => void;
  onOpenShortlink: (target: ShortlinkModalTarget) => void;
  onNotify: (message: string) => void;
  isLocalPreviewRuntime?: boolean;
  onSiteTransferred?: (payload: {
    site: SiteProject;
    auditLogs?: import('@/lib/types').AutoPostLog[];
    status: 'pending' | 'completed' | 'cancelled' | 'declined';
    transferredMediaCount?: number;
  }) => void;
  readOnly?: boolean;
  shareToken?: string;
  collaboratorDisplayName?: string;
  collaboratorEmail?: string;
  controlledStudioTab?: StudioTab | null;
  onStudioTabChange?: (tab: StudioTab) => void;
}

const ACCENT_PRESETS = ['#2563EB', '#0F766E', '#4F46E5', '#B45309', '#BE123C', '#0F172A'];

type StudioTab =
  | 'canvas'
  | 'templates'
  | 'seo'
  | 'code'
  | 'media'
  | 'posts'
  | 'products'
  | 'addons'
  | 'analytics'
  | 'ads'
  | 'settings';

function createNewSiteBlock(type: BlockType, hostname: string): SiteBlock {
  const stamp = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 6);
  if (type === 'flipbook') {
    return {
      id: `blk_${stamp}_${rand}`,
      type: 'flipbook',
      visible: true,
      eyebrow: 'KATALOG INTERAKTIF 3D',
      heading: 'Lookbook & Katalog Edisi Pilihan',
      subheading: 'Balik halaman secara interaktif lengkap dengan efek suara kertas dan mode layar penuh.',
      flipbookTransition: 'curl',
      flipbookSoundEffect: 'paper-crisp',
      items: [
        {
          id: `it_${stamp}_1`,
          title: 'Halaman 01 — Sampul & Pengantar',
          description: `Selamat datang di katalog digital interaktif ${hostname}.`,
          meta: 'HALAMAN 01',
        },
        {
          id: `it_${stamp}_2`,
          title: 'Halaman 02 — Sorotan Koleksi Utama',
          description: 'Rincian spesifikasi, cerita karya, dan daftar layanan unggulan.',
          meta: 'HALAMAN 02',
        },
        {
          id: `it_${stamp}_3`,
          title: 'Halaman 03 — Cara Pemesanan & Kontak',
          description: 'Hubungi tim kami atau checkout langsung melalui halaman ini.',
          meta: 'HALAMAN 03',
        },
      ],
    };
  }
  if (type === 'quiz') {
    return {
      id: `blk_${stamp}_${rand}`,
      type: 'quiz',
      visible: true,
      eyebrow: 'KUIS INTERAKTIF',
      heading: 'Uji Pemahaman & Kuis Singkat',
      subheading: 'Jawab pertanyaan pilihan ganda di bawah ini untuk melihat skor dan pembahasan instan.',
      items: [
        {
          id: `it_${stamp}_1`,
          title: 'Apa keunggulan utama publikasi situs di ekosistem VZ Builder?',
          description: 'Setiap situs langsung aktif di wildcard domain dengan SSL dan CDN.',
          meta: '10 Poin',
          options: [
            'Subdomain wildcard instan + SSL otomatis',
            'Harus sewa server fisik sendiri',
            'Tidak mendukung perangkat mobile',
          ],
          correctIndex: 0,
          explanation: 'Semua situs mendapatkan subdomain wildcard dengan SSL otomatis dan edge caching.',
        },
        {
          id: `it_${stamp}_2`,
          title: 'Bagaimana cara kerja pembayaran QRIS Dinamis EMVCo?',
          description: 'Tag 54 menyimpan nominal transaksi dan diverifikasi dengan checksum CRC-16.',
          meta: '10 Poin',
          options: [
            'Nominal diketik manual tanpa checksum',
            'Menyisipkan Tag 54 nominal + kalkulasi ulang CRC-16/CCITT-FALSE',
            'Hanya berlaku untuk pembayaran tunai',
          ],
          correctIndex: 1,
          explanation: 'EMVCo QRIS Dinamis menyisipkan Tag 54 dan menghitung ulang 4 digit hex CRC-16.',
        },
      ],
    };
  }
  if (type === 'booking') {
    return {
      id: `blk_${stamp}_${rand}`,
      type: 'booking',
      visible: true,
      eyebrow: 'RESERVASI & PORTOFOLIO',
      heading: 'Booking Jadwal Sesi & Galeri Lightbox',
      subheading: 'Pilih paket layanan, tentukan tanggal & jam kedatangan, atau klik karya untuk membuka Lightbox.',
      items: [
        {
          id: `it_${stamp}_1`,
          title: 'Paket Sesi Eksklusif Studio (2 Jam)',
          description: 'Termasuk konsultasi konsep, 25 file hasil olah resolusi tinggi, dan cetak 10R.',
          meta: 'Rp 750.000',
        },
        {
          id: `it_${stamp}_2`,
          title: 'Paket Komersial & Katalog Produk',
          description: 'Sesi foto/konsultasi penuh untuk kebutuhan brand dan katalog toko online.',
          meta: 'Rp 1.450.000',
        },
      ],
    };
  }
  if (type === 'calendar_downloads') {
    return {
      id: `blk_${stamp}_${rand}`,
      type: 'calendar_downloads',
      visible: true,
      eyebrow: 'AGENDA & PUSAT UNDUHAN',
      heading: 'Kalender Kegiatan & Berkas Resmi',
      subheading: 'Jadwal kegiatan terbaru beserta dokumen panduan yang dapat diunduh langsung dari Multi-CDN.',
      items: [
        {
          id: `it_${stamp}_1`,
          title: 'Rilis Katalog & Sesi Live Q&A',
          description: 'Paparan pembaruan layanan dan panduan teknis bersama seluruh komunitas.',
          meta: '2026-12-15 · 19:00 WIB',
          cdnProvider: 'cloudflare_r2',
          fileSizeLabel: 'PDF · 2.4 MB',
          downloadUrl: '#unduh-panduan-rilis',
        },
        {
          id: `it_${stamp}_2`,
          title: 'Bundel Silabus & Formulir Pendaftaran',
          description: 'Dokumen persyaratan lengkap dalam format terverifikasi SHA-256.',
          meta: '2026-12-20 · 09:00 WIB',
          cdnProvider: 'cloudflare_r2',
          fileSizeLabel: 'ZIP · 5.1 MB',
          downloadUrl: '#unduh-bundel-formulir',
        },
      ],
    };
  }
  if (type === 'member_card') {
    return {
      id: `blk_${stamp}_${rand}`,
      type: 'member_card',
      visible: true,
      eyebrow: 'STUDIO KARTU MEMBER & QR LINK-IN-BIO',
      heading: 'Cetak Kartu Identitas Komunitas & Member (1040×640 PNG)',
      subheading:
        'Isi nama, faksi/jabatan, domisili kota nyata atau dunia game, serta tautan Link-in-Bio untuk mengunduh kartu member PNG beresolusi tinggi.',
      memberCardPrefix: 'JMK-ID',
      memberCardDefaultRole: 'Warga Kehormatan & Kreator',
    };
  }
  if (type === 'hybrid_map') {
    return {
      id: `blk_${stamp}_${rand}`,
      type: 'hybrid_map',
      visible: true,
      eyebrow: 'PETA PIN INTERAKTIF HYBRID',
      heading: 'Peta Lokasi Layanan & Atlas Denah Komunitas',
      subheading:
        'Beralih antara peta koordinat GPS lokasi cabang nyata dan denah atlas interaktif tempat anggota menandai titik kumpul.',
      mapMode: 'store_locator',
      items: [
        {
          id: `it_${stamp}_1`,
          title: `Pos Utama ${hostname}`,
          meta: 'Store Locator · Cabang Pusat',
          description: 'Titik layanan utama yang siap dikunjungi beserta tautan rute peta.',
          pinLat: -7.406,
          pinLng: 111.446,
          pinXPercent: 35,
          pinYPercent: 45,
          pinCategory: 'Pusat Layanan',
        },
        {
          id: `it_${stamp}_2`,
          title: 'Titik Kopdar & Alun-Alun Komunitas',
          meta: 'Denah Komunitas · Zona Kreatif',
          description: 'Lokasi berkumpul anggota komunitas dan pameran karya.',
          pinLat: -7.7956,
          pinLng: 110.3695,
          pinXPercent: 68,
          pinYPercent: 58,
          pinCategory: 'Titik Komunitas',
        },
      ],
    };
  }
  if (type === 'custom_header') {
    return {
      id: `blk_${stamp}_${rand}`,
      type: 'custom_header',
      visible: true,
      eyebrow: 'CUSTOM HEADER & MENU',
      heading: hostname,
      subheading: 'Navigasi kustom dengan Hamburger, Titik 3, dan Dropdown',
      navStyle: 'hybrid_responsive',
      mobileTriggerStyle: 'hamburger',
      ctaLabel: 'Hubungi Kami',
      ctaHref: '#cta',
    };
  }
  if (type === 'custom_footer') {
    return {
      id: `blk_${stamp}_${rand}`,
      type: 'custom_footer',
      visible: true,
      eyebrow: 'CUSTOM FOOTER',
      heading: hostname,
      subheading: 'Footer multi-kolom dengan tautan cepat ke seluruh halaman /$page.',
      body: `© ${new Date().getFullYear()} ${hostname}`,
    };
  }
  if (type === 'page_directory') {
    return {
      id: `blk_${stamp}_${rand}`,
      type: 'page_directory',
      visible: true,
      eyebrow: 'DIREKTORI HALAMAN',
      heading: 'Jelajahi Semua Halaman & Layanan',
      subheading:
        'Akses cepat ke seluruh halaman multi-slug /$page yang tersedia di situs ini.',
    };
  }
  if (type === 'file_converter') {
    return {
      id: `blk_${stamp}_${rand}`,
      type: 'file_converter',
      visible: true,
      eyebrow: 'ADD-ON · CONVERT.VZ.GAY',
      heading: 'Konverter Berkas & Utilitas Instan',
      subheading:
        'Widget plug-and-play dari add-on convert.vz.gay untuk konversi Gambar (PNG/JPG/WEBP), CSV↔JSON, Markdown→HTML, Base64, dan SHA-256 langsung di browser.',
      converterMode: 'auto_hybrid',
      converterSourceFormat: 'PNG',
      converterTargetFormat: 'WEBP',
      converterLockPreset: false,
      converterMaxFileMb: 25,
    };
  }
  if (type === 'site_search') {
    return {
      id: `blk_${stamp}_${rand}`,
      type: 'site_search',
      visible: true,
      eyebrow: 'PENCARIAN INTERNAL SITUS',
      heading: `Cari Konten di ${hostname}`,
      subheading:
        'Temukan halaman, artikel blog, maupun produk toko secara instan khusus di dalam subdomain situs ini.',
      searchPlaceholder: `Cari di ${hostname}...`,
      searchIncludePages: true,
      searchIncludePosts: true,
      searchIncludeProducts: true,
    };
  }
  if (type === 'theme_switcher') {
    return {
      id: `blk_${stamp}_${rand}`,
      type: 'theme_switcher',
      visible: true,
      eyebrow: 'TAMPILAN & KENYAMANAN BACA',
      heading: 'Mode Tema Pengunjung (Light / Dark / System)',
      subheading:
        'Pilih tampilan Terang, Gelap, atau ikuti preferensi perangkat Anda. Pilihan tersimpan otomatis untuk subdomain ini.',
      alignment: 'center',
      themeSwitcherStyle: 'segmented',
      themeSwitcherDefaultMode: 'site_default',
      themeSwitcherShowLabels: true,
      themeSwitcherShowSystemHint: true,
    };
  }
  return {
    id: `blk_${stamp}_${rand}`,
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
    subheading: 'Sesuaikan teks dan tata letak dari panel inspektor di sebelah kanan.',
    ctaLabel: type === 'hero' || type === 'cta' ? 'Mulai Sekarang' : undefined,
    ctaHref: type === 'hero' || type === 'cta' ? '#' : undefined,
    body: type === 'richtext' ? 'Tulis konten paragraf atau catatan Markdown Anda di sini.' : undefined,
    alignment: type === 'cta' ? 'center' : 'left',
    items:
      type === 'features' ||
      type === 'pricing' ||
      type === 'faq' ||
      type === 'testimonials'
        ? [
            {
              id: `it_${stamp}_1`,
              title:
                type === 'faq'
                  ? 'Bagaimana cara kerja subdomain otomatis?'
                  : type === 'testimonials'
                    ? 'Alya Nurhaliza'
                    : 'Item Pertama',
              description:
                type === 'faq'
                  ? `Setiap publikasi tersinkron otomatis ke ${hostname} dengan SSL aktif.`
                  : 'Deskripsi ringkas poin utama atau fitur produk Anda.',
              meta:
                type === 'pricing'
                  ? 'Rp 99.000'
                  : type === 'testimonials'
                    ? 'Pelanggan'
                    : 'Unggulan',
            },
            {
              id: `it_${stamp}_2`,
              title:
                type === 'faq'
                  ? 'Apakah mendukung auto-posting?'
                  : type === 'testimonials'
                    ? 'Rendra Saputra'
                    : 'Item Kedua',
              description:
                type === 'faq'
                  ? 'Ya, jadwalkan artikel atau peluncuran produk agar terbit otomatis sesuai jadwal.'
                  : 'Penjelasan tambahan yang ringkas dan jelas.',
              meta:
                type === 'pricing'
                  ? 'Rp 249.000'
                  : type === 'testimonials'
                    ? 'Pengguna'
                    : 'Cepat',
            },
          ]
        : undefined,
  };
}

export function VisualBuilder({
  lang,
  site,
  media,
  sharedWithMe,
  storageSummary,
  folders,
  actorEmail,
  mediaSessionVersion,
  onRetryMediaSession,
  getAuthHeaders,
  onCreateCowSnapshot,
  onOpenRecycleBin,
  onMediaUploaded,
  onMediaUpdated,
  onMediaDeleted,
  onFoldersChanged,
  onFolderDeleted,
  onChangeSite,
  onSaveSite,
  onSchedulePost,
  onOpenShortlink,
  onNotify,
  isLocalPreviewRuntime = false,
  onSiteTransferred,
  readOnly = false,
  shareToken,
  collaboratorDisplayName,
  collaboratorEmail,
  controlledStudioTab = null,
  onStudioTabChange,
}: VisualBuilderProps) {
  const initialCreationMode = resolveSiteCreationMode(site);
  const [internalStudioTab, setInternalStudioTab] = useState<StudioTab>(
    initialCreationMode === 'scratch_code'
      ? 'code'
      : initialCreationMode === 'scratch_blocks' && site.blocks.length === 0
        ? 'canvas'
        : site.service === 'blog'
          ? 'posts'
          : site.service === 'business'
            ? 'products'
            : 'canvas'
  );
  const studioTab: StudioTab = controlledStudioTab ?? internalStudioTab;
  const setStudioTab = (next: StudioTab) => {
    setInternalStudioTab(next);
    onStudioTabChange?.(next);
  };
  const [initialSavedHostname] = useState<string>(site.hostname);
  const [activePageId, setActivePageId] = useState<'home' | string>('home');
  const [selectedBlockId, setSelectedBlockId] = useState<string>(site.blocks[0]?.id ?? '');
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [mobileCanvasPane, setMobileCanvasPane] = useState<'preview' | 'layers' | 'inspector'>(
    'preview'
  );
  const [consoleLogs, setConsoleLogs] = useState<SandboxConsoleEntry[]>([]);
  const [inspectedElement, setInspectedElement] = useState<SandboxInspectedElement | null>(null);
  const [codeTargetFilePath, setCodeTargetFilePath] = useState<string | undefined>(undefined);

  // Resizable Left & Right Studio Panels (<-> col-resize) + Live Block Preview state
  const [leftPaneWidth, setLeftPaneWidth] = useState<number>(() => {
    if (typeof window === 'undefined') return DEFAULT_LEFT_PANE_WIDTH;
    const saved = Number(window.localStorage.getItem('vz_studio_left_pane_w'));
    return Number.isFinite(saved) && saved >= 220
      ? clampStudioPaneWidth(saved, 'left')
      : DEFAULT_LEFT_PANE_WIDTH;
  });
  const [rightPaneWidth, setRightPaneWidth] = useState<number>(() => {
    if (typeof window === 'undefined') return DEFAULT_RIGHT_PANE_WIDTH;
    const saved = Number(window.localStorage.getItem('vz_studio_right_pane_w'));
    return Number.isFinite(saved) && saved >= 240
      ? clampStudioPaneWidth(saved, 'right')
      : DEFAULT_RIGHT_PANE_WIDTH;
  });
  const [resizingSide, setResizingSide] = useState<'left' | 'right' | null>(null);
  const canvasRowRef = useRef<HTMLDivElement | null>(null);
  const dragOriginRef = useRef<{
    side: 'left' | 'right';
    startX: number;
    startLeftW: number;
    startRightW: number;
  } | null>(null);

  const [hoveredBlockPreview, setHoveredBlockPreview] = useState<{
    type: BlockType;
    top: number;
    left: number;
  } | null>(null);
  const hoverDismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [modalPreviewBlockType, setModalPreviewBlockType] = useState<BlockType | null>(null);
  const [blockSearchQuery, setBlockSearchQuery] = useState<string>('');

  useEffect(() => {
    if (!resizingSide) return;

    const prevCursor = document.body.style.cursor;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const handlePointerMove = (evt: PointerEvent) => {
      const origin = dragOriginRef.current;
      if (!origin) return;
      const containerW = canvasRowRef.current?.getBoundingClientRect().width ?? window.innerWidth;
      const deltaX = evt.clientX - origin.startX;

      if (origin.side === 'left') {
        const nextLeft = clampStudioPaneWidth(
          origin.startLeftW + deltaX,
          'left',
          origin.startRightW,
          containerW
        );
        setLeftPaneWidth(nextLeft);
        try {
          window.localStorage.setItem('vz_studio_left_pane_w', String(nextLeft));
        } catch {
          // ignore storage quota
        }
      } else {
        const nextRight = clampStudioPaneWidth(
          origin.startRightW - deltaX,
          'right',
          origin.startLeftW,
          containerW
        );
        setRightPaneWidth(nextRight);
        try {
          window.localStorage.setItem('vz_studio_right_pane_w', String(nextRight));
        } catch {
          // ignore storage quota
        }
      }
    };

    const handlePointerUp = () => {
      dragOriginRef.current = null;
      setResizingSide(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    return () => {
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevUserSelect;
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [resizingSide]);

  const scheduleHideHoverPreview = () => {
    if (hoverDismissTimerRef.current) {
      clearTimeout(hoverDismissTimerRef.current);
    }
    hoverDismissTimerRef.current = setTimeout(() => {
      setHoveredBlockPreview(null);
    }, 180);
  };

  const cancelHideHoverPreview = () => {
    if (hoverDismissTimerRef.current) {
      clearTimeout(hoverDismissTimerRef.current);
      hoverDismissTimerRef.current = null;
    }
  };

  // Real-time Collaborative Room state (Durable Object / SSE Hub) with anti-cursor-jump refs
  const [showCollabModal, setShowCollabModal] = useState(false);
  const [participants, setParticipants] = useState<CollabParticipantPresence[]>([]);
  const [collabConnected, setCollabConnected] = useState(false);
  const clientIdRef = useRef<string>('');
  const latestSiteRef = useRef<SiteProject>(site);
  const activeTabRef = useRef<StudioTab>(studioTab);
  const selectedBlockIdRef = useRef<string>(selectedBlockId);
  const focusedFieldKeyRef = useRef<string | null>(null);
  const lastLocalEditAtRef = useRef<number>(0);
  const onChangeSiteRef = useRef(onChangeSite);
  const getAuthHeadersRef = useRef(getAuthHeaders);

  useEffect(() => {
    latestSiteRef.current = site;
  }, [site]);

  useEffect(() => {
    activeTabRef.current = studioTab;
  }, [studioTab]);

  useEffect(() => {
    selectedBlockIdRef.current = selectedBlockId;
  }, [selectedBlockId]);

  useEffect(() => {
    onChangeSiteRef.current = onChangeSite;
  }, [onChangeSite]);

  useEffect(() => {
    getAuthHeadersRef.current = getAuthHeaders;
  }, [getAuthHeaders]);

  useEffect(() => {
    if (!clientIdRef.current) {
      clientIdRef.current = `vzc_${Math.random().toString(36).slice(2, 10)}`;
    }
    const clientId = clientIdRef.current;
    const displayName =
      collaboratorDisplayName ||
      (collaboratorEmail ? collaboratorEmail.split('@')[0] : 'Studio Owner');
    const email = collaboratorEmail || actorEmail || site.ownerEmail || 'nabhan@vz.gay';
    const role = readOnly ? 'viewer' : shareToken ? 'editor' : 'owner';

    const sendHeartbeat = async () => {
      try {
        const authHeaders = getAuthHeadersRef.current ? await getAuthHeadersRef.current() : {};
        const res = await fetch(`/api/sites/${encodeURIComponent(site.id)}/collab`, {
          method: 'POST',
          headers: { ...authHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'presence_heartbeat',
            clientId,
            shareToken,
            displayName,
            email,
            role,
            activeTab: activeTabRef.current,
            selectedBlockId: selectedBlockIdRef.current,
          }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as { participants?: CollabParticipantPresence[] };
        if (Array.isArray(data.participants)) {
          setParticipants(data.participants);
        }
      } catch {
        // ignore transient offline
      }
    };

    void sendHeartbeat();
    const hbTimer = setInterval(() => void sendHeartbeat(), 12_000);

    let es: EventSource | null = null;
    if (typeof window !== 'undefined' && 'EventSource' in window) {
      const streamParams = new URLSearchParams({
        siteId: site.id,
        clientId,
      });
      if (shareToken) streamParams.set('shareToken', shareToken);
      es = new EventSource(`/api/collab/stream?${streamParams.toString()}`);
      es.onopen = () => setCollabConnected(true);
      es.onerror = () => setCollabConnected(false);
      es.onmessage = (evt) => {
        try {
          const payload = JSON.parse(evt.data) as {
            type?: string;
            participants?: CollabParticipantPresence[];
            site?: SiteProject;
            actorClientId?: string;
          };
          if (Array.isArray(payload.participants)) {
            setParticipants(payload.participants);
          }
          if (
            payload.type === 'site_updated' &&
            payload.site &&
            payload.actorClientId !== clientId
          ) {
            const isActivelyTyping = Date.now() - lastLocalEditAtRef.current < 1500;
            const merged = mergeRemoteSiteSnapshot(latestSiteRef.current, payload.site, {
              focusedFieldKey: focusedFieldKeyRef.current,
              isActivelyTyping,
            });
            onChangeSiteRef.current(merged);
          }
        } catch {
          // ignore malformed SSE event
        }
      };
    }

    return () => {
      clearInterval(hbTimer);
      if (es) es.close();
      void (async () => {
        const authHeaders = getAuthHeadersRef.current ? await getAuthHeadersRef.current() : {};
        await fetch(`/api/sites/${encodeURIComponent(site.id)}/collab`, {
          method: 'POST',
          headers: { ...authHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'presence_leave',
            clientId,
            shareToken,
          }),
        });
      })().catch(() => {});
    };
  }, [
    site.id,
    site.ownerEmail,
    actorEmail,
    readOnly,
    shareToken,
    collaboratorDisplayName,
    collaboratorEmail,
  ]);

  // Drag-and-drop state for block ordering & palette drop
  const [draggedBlockIndex, setDraggedBlockIndex] = useState<number | null>(null);
  const [dragOverBlockIndex, setDragOverBlockIndex] = useState<number | null>(null);

  // Blog Post Composer & Editor state (synchronized with authoritative site.posts store)
  const defaultPostAuthor = site.ownerEmail ? site.ownerEmail.split('@')[0] || 'author' : 'author';
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [blogDraftEdit, setBlogDraftEdit] = useState<{
    syncedSignature: string | null;
    isDirty: boolean;
    form: BlogDraftFormState;
  }>(() => ({
    syncedSignature: null,
    isDirty: false,
    form: createEmptyBlogDraftForm(defaultPostAuthor),
  }));
  const [postError, setPostError] = useState<string | null>(null);
  const [postSaving, setPostSaving] = useState(false);
  const postFormRef = useRef<HTMLFormElement | null>(null);
  const editingPostIdRef = useRef<string | null>(null);

  const syncedBlog = resolveBlogDraftEditorSync({
    selectedPostId: editingPostId,
    posts: site.posts,
    currentForm: blogDraftEdit.form,
    isDirty: blogDraftEdit.isDirty,
    lastSyncedSignature: blogDraftEdit.syncedSignature,
    defaultAuthorName: defaultPostAuthor,
  });
  const activePostForm = syncedBlog.shouldUpdate ? syncedBlog.nextForm : blogDraftEdit.form;
  const effectiveEditingPostId = syncedBlog.resetSelection ? null : editingPostId;

  const updatePostFormField = (patch: Partial<BlogDraftFormState>) => {
    setBlogDraftEdit({
      syncedSignature: syncedBlog.nextSignature,
      isDirty: true,
      form: { ...activePostForm, ...patch },
    });
  };

  // Marketplace Product Composer & Editor state (synchronized with authoritative site.products store)
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productDraftEdit, setProductDraftEdit] = useState<{
    syncedSignature: string | null;
    isDirty: boolean;
    form: ProductDraftFormState;
  }>(() => ({
    syncedSignature: null,
    isDirty: false,
    form: createEmptyProductDraftForm(),
  }));
  const [prodError, setProdError] = useState<string | null>(null);
  const [prodSaving, setProdSaving] = useState(false);
  const prodFormRef = useRef<HTMLFormElement | null>(null);
  const editingProductIdRef = useRef<string | null>(null);

  const syncedProduct = resolveProductEditorSync({
    selectedProductId: editingProductId,
    products: site.products,
    currentForm: productDraftEdit.form,
    isDirty: productDraftEdit.isDirty,
    lastSyncedSignature: productDraftEdit.syncedSignature,
  });
  const activeProductForm = syncedProduct.shouldUpdate
    ? syncedProduct.nextForm
    : productDraftEdit.form;
  const effectiveEditingProductId = syncedProduct.resetSelection ? null : editingProductId;

  const updateProductFormField = (patch: Partial<ProductDraftFormState>) => {
    setProductDraftEdit({
      syncedSignature: syncedProduct.nextSignature,
      isDirty: true,
      form: { ...activeProductForm, ...patch },
    });
  };

  const sitePages = site.pages ?? [];
  const activeSubPage =
    activePageId === 'home'
      ? null
      : sitePages.find((p) => p.id === activePageId) ?? null;
  const activeCanvasBlocks = activeSubPage ? activeSubPage.blocks : site.blocks;

  const selectedBlock =
    activeCanvasBlocks.find((b) => b.id === selectedBlockId) ??
    activeCanvasBlocks[0] ??
    null;

  const domainRules = getAllowedDomainsForService(site.service, site.accountMode);
  const blogLimitCfg = getEffectiveBlogLimitConfig(site);
  const currentQuota = evaluateBlogPostQuota({ site, nextPosts: site.posts });

  const applyGuardedSiteChange = (nextSite: SiteProject) => {
    if (readOnly) {
      onNotify(
        lang === 'id'
          ? 'Mode Baca-Saja (View-Only): Anda hanya dapat melihat tampilan editor.'
          : 'View-Only Mode: Editing is disabled on this shared link.'
      );
      return;
    }
    lastLocalEditAtRef.current = getCurrentTimestampMs();
    onChangeSite(nextSite);
  };

  const updateBlocks = (nextBlocks: SiteBlock[]) => {
    if (activeSubPage) {
      const nextPages = sitePages.map((pg) =>
        pg.id === activeSubPage.id
          ? { ...pg, blocks: nextBlocks, updatedAt: new Date().toISOString() }
          : pg
      );
      applyGuardedSiteChange({ ...site, pages: nextPages });
      return;
    }
    applyGuardedSiteChange({ ...site, blocks: nextBlocks });
  };

  const addBlock = (type: BlockType, insertAt?: number) => {
    if (readOnly) {
      applyGuardedSiteChange(site);
      return;
    }
    const newBlock = createNewSiteBlock(type, site.hostname);
    const nextBlocks = [...activeCanvasBlocks];
    if (typeof insertAt === 'number' && insertAt >= 0 && insertAt <= nextBlocks.length) {
      nextBlocks.splice(insertAt, 0, newBlock);
    } else {
      nextBlocks.push(newBlock);
    }
    updateBlocks(nextBlocks);
    setSelectedBlockId(newBlock.id);
  };

  const moveBlock = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= activeCanvasBlocks.length) return;
    updateBlocks(reorderBlocks(activeCanvasBlocks, index, target));
  };

  const handleDuplicateBlock = (index: number) => {
    const res = duplicateBlockAt(activeCanvasBlocks, index);
    updateBlocks(res.blocks);
    if (res.duplicatedId) {
      setSelectedBlockId(res.duplicatedId);
    }
  };

  const updateSelectedBlock = (patch: Partial<SiteBlock>) => {
    if (!selectedBlock) return;
    updateBlocks(
      activeCanvasBlocks.map((b) => (b.id === selectedBlock.id ? { ...b, ...patch } : b))
    );
  };

  const startEditPost = (postOrId: BlogPost | string) => {
    const targetId = typeof postOrId === 'string' ? postOrId : postOrId.id;
    const authoritative =
      site.posts.find((p) => p.id === targetId) ??
      (typeof postOrId === 'string' ? null : postOrId);
    if (!authoritative) return;
    editingPostIdRef.current = authoritative.id;
    setEditingPostId(authoritative.id);
    setBlogDraftEdit({
      syncedSignature: computeBlogPostStoreSignature(authoritative),
      isDirty: false,
      form: populateBlogDraftFormFromPost(authoritative),
    });
    setPostError(null);
    postFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const cancelEditPost = () => {
    editingPostIdRef.current = null;
    setEditingPostId(null);
    setBlogDraftEdit({
      syncedSignature: null,
      isDirty: false,
      form: createEmptyBlogDraftForm(defaultPostAuthor),
    });
    setPostError(null);
  };

  const submitBlogPost = async (targetPostStatus: 'published' | 'draft') => {
    if (readOnly) {
      applyGuardedSiteChange(site);
      return;
    }
    setPostError(null);
    const {
      title: postTitle,
      slug: postSlug,
      excerpt: postExcerpt,
      content: postContent,
      imageUrl: postImageUrl,
      tags: postTags,
      authorName: postAuthorName,
    } = activePostForm;

    if (postTitle.trim().length < 3 || postContent.trim().length < 5) {
      setPostError('Judul minimal 3 karakter dan isi artikel minimal 5 karakter.');
      return;
    }

    const nowMs = getCurrentTimestampMs();
    const nowIso = new Date(nowMs).toISOString();
    const existingPost = effectiveEditingPostId
      ? site.posts.find((p) => p.id === effectiveEditingPostId) ?? null
      : null;

    const desiredSlug = postSlug.trim() || postTitle.trim();
    const uniqueSlug = ensureUniquePostSlug(desiredSlug, site.posts, existingPost?.id);
    const parsedTags = postTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const resolvedAuthor = postAuthorName.trim() || defaultPostAuthor;

    const savedPost: BlogPost = existingPost
      ? {
          ...existingPost,
          slug: uniqueSlug,
          title: postTitle.trim(),
          excerpt: postExcerpt.trim() || postContent.trim().slice(0, 150),
          content: postContent.trim(),
          imageUrl: postImageUrl.trim() || undefined,
          authorName: resolvedAuthor,
          tags: parsedTags,
          status: targetPostStatus,
          publishedAt:
            targetPostStatus === 'published'
              ? existingPost.publishedAt ?? nowIso
              : existingPost.publishedAt,
          updatedAt: nowIso,
        }
      : {
          id: `post_${nowMs}`,
          slug: uniqueSlug,
          title: postTitle.trim(),
          excerpt: postExcerpt.trim() || postContent.trim().slice(0, 150),
          content: postContent.trim(),
          imageUrl: postImageUrl.trim() || undefined,
          authorName: resolvedAuthor,
          tags: parsedTags,
          status: targetPostStatus,
          publishedAt: targetPostStatus === 'published' ? nowIso : null,
          scheduledAt: null,
          source: 'manual',
          updatedAt: nowIso,
        };

    const nextPosts = existingPost
      ? site.posts.map((p) => (p.id === existingPost.id ? savedPost : p))
      : [savedPost, ...site.posts];

    if (targetPostStatus === 'published') {
      const check = evaluateBlogPostQuota({ site, nextPosts, nowIso });
      if (!check.allowed) {
        setPostError(check.errorMessage ?? 'Batas posting Go-Blog tercapai.');
        return;
      }
    }

    const previousSite = site;
    const updated: SiteProject = { ...site, posts: nextPosts };
    const submittingPostId = effectiveEditingPostId;
    setPostSaving(true);
    try {
      onChangeSite(updated);
      const savedOk = await onSaveSite(updated, site.status, clientIdRef.current);
      if (!savedOk) {
        onChangeSite(previousSite);
        setPostError(
          'Gagal menyimpan artikel ke server. Periksa sesi login atau koneksi Anda lalu coba simpan ulang.'
        );
        return;
      }
      // Only reset or refresh the form if the user hasn't already selected a different draft during save
      if (editingPostIdRef.current === submittingPostId) {
        if (existingPost && targetPostStatus === 'draft') {
          setBlogDraftEdit({
            syncedSignature: computeBlogPostStoreSignature(savedPost),
            isDirty: false,
            form: populateBlogDraftFormFromPost(savedPost),
          });
        } else {
          cancelEditPost();
        }
      }
      if (targetPostStatus === 'draft') {
        onNotify(
          existingPost
            ? `Perubahan draf "${savedPost.title}" tersimpan.`
            : `Draf artikel "${savedPost.title}" tersimpan.`
        );
      } else if (site.status === 'draft') {
        onNotify(
          `Artikel "${savedPost.title}" ditandai TERBIT, tetapi situs ${site.hostname} masih berstatus DRAF. Klik "Publikasikan" agar tampil publik.`
        );
      }
    } finally {
      setPostSaving(false);
    }
  };

  const handleAddBlogPost = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitBlogPost('published');
  };

  const startEditProduct = (prodOrId: MarketplaceProduct | string) => {
    const targetId = typeof prodOrId === 'string' ? prodOrId : prodOrId.id;
    const authoritative =
      site.products.find((p) => p.id === targetId) ??
      (typeof prodOrId === 'string' ? null : prodOrId);
    if (!authoritative) return;
    editingProductIdRef.current = authoritative.id;
    setEditingProductId(authoritative.id);
    setProductDraftEdit({
      syncedSignature: computeProductStoreSignature(authoritative),
      isDirty: false,
      form: populateProductDraftFormFromStore(authoritative),
    });
    setProdError(null);
    prodFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const cancelEditProduct = () => {
    editingProductIdRef.current = null;
    setEditingProductId(null);
    setProductDraftEdit({
      syncedSignature: null,
      isDirty: false,
      form: createEmptyProductDraftForm(),
    });
    setProdError(null);
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) {
      applyGuardedSiteChange(site);
      return;
    }
    setProdError(null);
    const {
      name: prodName,
      sku: prodSku,
      category: prodCategory,
      price: prodPrice,
      stock: prodStock,
      imageUrl: prodImageUrl,
      summary: prodSummary,
    } = activeProductForm;

    if (prodName.trim().length < 2) {
      setProdError('Nama produk minimal 2 karakter.');
      return;
    }
    const nowMs = getCurrentTimestampMs();
    const nowIso = new Date(nowMs).toISOString();
    const existingProd = effectiveEditingProductId
      ? site.products.find((p) => p.id === effectiveEditingProductId) ?? null
      : null;

    const savedProduct: MarketplaceProduct = existingProd
      ? {
          ...existingProd,
          sku: prodSku.trim().toUpperCase() || existingProd.sku,
          name: prodName.trim(),
          category: prodCategory.trim() || 'Umum',
          priceIdr: Math.max(0, Number(prodPrice) || 0),
          stock: Math.max(0, Number(prodStock) || 0),
          summary: prodSummary.trim() || `Tersedia di ${site.hostname}.`,
          imageUrl: prodImageUrl.trim() || undefined,
        }
      : {
          id: `prod_${nowMs}`,
          sku: prodSku.trim().toUpperCase() || generateFallbackSku(),
          name: prodName.trim(),
          category: prodCategory.trim() || 'Umum',
          priceIdr: Math.max(0, Number(prodPrice) || 0),
          stock: Math.max(0, Number(prodStock) || 0),
          summary: prodSummary.trim() || `Tersedia di ${site.hostname}.`,
          imageUrl: prodImageUrl.trim() || undefined,
          checkoutUrl: `https://${site.hostname}/#checkout`,
          qrisNote: 'QRIS Dinamis · VZ Business SaaS',
          status: 'active',
          featured: true,
          publishedAt: nowIso,
        };

    const nextProducts = existingProd
      ? site.products.map((p) => (p.id === existingProd.id ? savedProduct : p))
      : [savedProduct, ...site.products];

    const previousSite = site;
    const updated: SiteProject = { ...site, products: nextProducts };
    const submittingProductId = effectiveEditingProductId;
    setProdSaving(true);
    try {
      onChangeSite(updated);
      const savedOk = await onSaveSite(updated, site.status, clientIdRef.current);
      if (!savedOk) {
        onChangeSite(previousSite);
        setProdError(
          'Gagal menyimpan produk ke server. Periksa sesi login atau koneksi Anda lalu coba lagi.'
        );
        return;
      }
      if (editingProductIdRef.current === submittingProductId) {
        cancelEditProduct();
      }
      if (existingProd) {
        onNotify(`Perubahan produk "${savedProduct.name}" tersimpan.`);
      }
    } finally {
      setProdSaving(false);
    }
  };

  const frameWidthClass =
    viewport === 'mobile'
      ? 'max-w-[390px]'
      : viewport === 'tablet'
        ? 'max-w-[768px]'
        : 'max-w-full';

  return (
    <div className="flex flex-col h-[calc(100dvh-3.5rem)] overflow-hidden">
      {/* View-Only Banner when opened via a View-Only shared editor link */}
      {readOnly && (
        <div className="px-3 sm:px-4 py-1.5 bg-amber-500/15 border-b border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs flex items-center justify-between gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 font-semibold min-w-0 truncate">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              Mode Baca-Saja (View-Only Editor) — Tautan berbagi ini disetel hanya untuk melihat struktur & kanvas secara real-time.
            </span>
          </span>
          <span className="hidden sm:inline font-mono text-[11px] shrink-0">noindex · nofollow</span>
        </div>
      )}

      {/* Secondary Studio Mode Strip (Responsive: stacks cleanly into 2 compact rows on mobile) */}
      <div className="border-b border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] px-3 sm:px-4 py-2 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2 shrink-0">
        <div
          role="tablist"
          aria-label={lang === 'id' ? 'Tab Studio Editor' : 'Studio Editor Tabs'}
          className="w-full lg:w-auto flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#181C26] overflow-x-auto min-w-0"
        >
          {(
            [
              ['canvas', Layers, lang === 'id' ? 'Kanvas Visual' : 'Visual Canvas'],
              ['templates', LayoutTemplate, lang === 'id' ? 'Template & Desain' : 'Templates & Design'],
              ['seo', Search, 'SEO & Open Graph'],
              ['code', Code2, lang === 'id' ? 'Kode & Sandbox' : 'Code & Sandbox'],
              ['media', ImageIcon, `${lang === 'id' ? 'Aset & Media' : 'Assets & Media'} (${media.length})`],
              ['posts', FileText, `${lang === 'id' ? 'Artikel Blog' : 'Blog Posts'} (${site.posts.length})`],
              ['products', ShoppingBag, `${lang === 'id' ? 'Produk' : 'Products'} (${site.products.length})`],
              ['addons', Puzzle, lang === 'id' ? 'Modul & Add-on' : 'Modules & Add-ons'],
              ['analytics', BarChart3, 'Analytics'],
              ['ads', Megaphone, lang === 'id' ? 'Iklan' : 'Ads'],
              ['settings', Settings, lang === 'id' ? 'Domain & Pengaturan' : 'Domains & Settings'],
            ] as const
          ).map(([tabKey, Icon, label]) => (
            <button
              key={tabKey}
              type="button"
              role="tab"
              aria-selected={studioTab === tabKey}
              onClick={() => setStudioTab(tabKey)}
              className={`inline-flex items-center gap-1.5 min-h-[34px] px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                studioTab === tabKey
                  ? 'bg-white dark:bg-[#232938] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between lg:justify-end gap-2 shrink-0">
          {/* Compact site hostname indicator on mobile/tablet */}
          <span className="lg:hidden font-mono text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate max-w-[140px]">
            {site.hostname}
          </span>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Live Collaborator Presence Indicator + Share & Collaborate Modal Trigger */}
            <div className="inline-flex items-center gap-1.5">
              <div className="hidden sm:flex items-center -space-x-1.5">
                {participants.slice(0, 4).map((p) => (
                  <span
                    key={p.clientId}
                    title={`${p.displayName} (${p.role})`}
                    style={{ backgroundColor: p.colorHex }}
                    className="w-6 h-6 rounded-full border-2 border-white dark:border-[#13161C] text-[10px] font-bold text-white inline-flex items-center justify-center uppercase"
                  >
                    {p.displayName.slice(0, 2)}
                  </span>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setShowCollabModal(true)}
                className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    collabConnected ? 'bg-emerald-300 animate-pulse' : 'bg-white/70'
                  }`}
                />
                <Users className="w-3.5 h-3.5 shrink-0" />
                <span className="sm:hidden">
                  {lang === 'id'
                    ? `Bagikan (${Math.max(1, participants.length)})`
                    : `Share (${Math.max(1, participants.length)})`}
                </span>
                <span className="hidden sm:inline">
                  {lang === 'id'
                    ? `Bagikan & Kolaborasi (${Math.max(1, participants.length)})`
                    : `Share & Collab (${Math.max(1, participants.length)})`}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                onOpenShortlink({
                  targetUrl: `https://${site.hostname}`,
                  title: site.name,
                  siteId: site.id,
                  existingShortUrl: site.shortUrl,
                })
              }
              className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5 shrink-0" />
              <span className="max-w-[90px] truncate">
                {site.shortUrl ? site.shortUrl.replace(/^https?:\/\//, '') : 'imy.li'}
              </span>
            </button>

            {studioTab === 'canvas' && (
              <div className="hidden lg:inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#181C26]">
                {(
                  [
                    ['desktop', Monitor, 'Desktop'],
                    ['tablet', Tablet, 'Tablet'],
                    ['mobile', Smartphone, 'Mobile'],
                  ] as const
                ).map(([mode, Icon, label]) => (
                  <button
                    key={mode}
                    type="button"
                    aria-label={`Pratinjau ${label}`}
                    onClick={() => setViewport(mode)}
                    className={`p-1.5 rounded-md cursor-pointer ${
                      viewport === mode
                        ? 'bg-white dark:bg-[#232938] text-blue-600 dark:text-blue-400 shadow-xs'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* STUDIO TAB 1: VISUAL CANVAS WITH DRAG-AND-DROP (MOBILE 3-PANE SWITCHER + DESKTOP 3-COLUMN) */}
      {studioTab === 'canvas' && (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          {/* Multi-Page /$page Manager Bar (Switch active canvas between Beranda / and any /$page) */}
          <PageManagerBar
            lang={lang}
            site={site}
            activePageId={activeSubPage ? activeSubPage.id : 'home'}
            onSelectPageId={(nextId) => {
              setActivePageId(nextId);
              const nextBlocks =
                nextId === 'home'
                  ? site.blocks
                  : sitePages.find((p) => p.id === nextId)?.blocks ?? [];
              setSelectedBlockId(nextBlocks[0]?.id ?? '');
            }}
            onChangePages={(nextPages) => applyGuardedSiteChange({ ...site, pages: nextPages })}
            onNotify={onNotify}
            readOnly={readOnly}
          />

          {/* Mobile / Tablet Pane Switcher so Preview, Block Layers, and Inspector each get 100% canvas area */}
          <div
            role="tablist"
            aria-label={lang === 'id' ? 'Mode Panel Kanvas Mobile' : 'Mobile Canvas Pane Switcher'}
            className="lg:hidden grid grid-cols-3 gap-1.5 p-2 bg-slate-50 dark:bg-[#11141B] border-b border-slate-200 dark:border-[#232732] shrink-0"
          >
            {(
              [
                ['preview', Eye, lang === 'id' ? 'Kanvas' : 'Canvas'],
                ['layers', Layers, `${lang === 'id' ? 'Blok' : 'Blocks'} (${activeCanvasBlocks.length})`],
                ['inspector', SlidersHorizontal, lang === 'id' ? 'Edit & Tema' : 'Edit & Theme'],
              ] as const
            ).map(([paneKey, Icon, label]) => (
              <button
                key={paneKey}
                type="button"
                role="tab"
                aria-selected={mobileCanvasPane === paneKey}
                onClick={() => setMobileCanvasPane(paneKey)}
                className={`min-h-[40px] px-2 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                  mobileCanvasPane === paneKey
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-white dark:bg-[#181C26] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-[#2A303E]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>

          <div
            ref={canvasRowRef}
            className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden relative"
          >
            {/* Left Rail: Draggable Block List & Draggable Block Palette (Resizable on Desktop) */}
            <div
              style={{
                ['--vz-left-pane-w' as string]: `${leftPaneWidth}px`,
              }}
              className={`${
                mobileCanvasPane === 'layers' ? 'flex-1 lg:flex-none block' : 'hidden lg:block'
              } w-full lg:w-[var(--vz-left-pane-w)] shrink-0 bg-white dark:bg-[#13161C] overflow-y-auto p-3.5 sm:p-4 space-y-5`}
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-white break-words">
                    {activeSubPage
                      ? `Blok /${activeSubPage.slug} (${activeCanvasBlocks.length})`
                      : lang === 'id'
                        ? `Struktur Blok (${activeCanvasBlocks.length})`
                        : `Block Layers (${activeCanvasBlocks.length})`}
                  </h3>
                  <span className="text-[10px] font-mono text-slate-400 shrink-0 tabular-nums">
                    Drag &amp; Drop · {leftPaneWidth}px
                  </span>
                </div>

                <div className="space-y-2">
                  {activeCanvasBlocks.map((block, index) => {
                    const selected = selectedBlock?.id === block.id;
                    const blockMeta = getBlockCatalogMeta(block.type);
                    const isDropTarget =
                      dragOverBlockIndex === index &&
                      draggedBlockIndex !== null &&
                      draggedBlockIndex !== index;

                    return (
                      <div
                        key={block.id}
                        draggable
                        onDragStart={(e) => {
                          setDraggedBlockIndex(index);
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData('text/plain', String(index));
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                          if (dragOverBlockIndex !== index) {
                            setDragOverBlockIndex(index);
                          }
                        }}
                        onDragLeave={() => {
                          if (dragOverBlockIndex === index) {
                            setDragOverBlockIndex(null);
                          }
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          const paletteType = e.dataTransfer.getData(
                            'application/x-vz-block-type'
                          ) as BlockType;
                          if (paletteType) {
                            addBlock(paletteType, index);
                          } else if (draggedBlockIndex !== null && draggedBlockIndex !== index) {
                            updateBlocks(
                              reorderBlocks(activeCanvasBlocks, draggedBlockIndex, index)
                            );
                          }
                          setDraggedBlockIndex(null);
                          setDragOverBlockIndex(null);
                        }}
                        onDragEnd={() => {
                          setDraggedBlockIndex(null);
                          setDragOverBlockIndex(null);
                        }}
                        className={`p-2.5 rounded-xl border transition-colors ${
                          isDropTarget
                            ? 'border-blue-600 ring-2 ring-blue-600/30 bg-blue-600/10'
                            : selected
                              ? 'border-blue-600 bg-blue-600/5 dark:bg-blue-500/10'
                              : 'border-slate-200 dark:border-[#232732]'
                        } ${draggedBlockIndex === index ? 'opacity-50' : ''}`}
                      >
                        <div className="flex items-start gap-2">
                          <span
                            title={lang === 'id' ? 'Seret untuk ubah urutan' : 'Drag to reorder'}
                            className="mt-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-grab active:cursor-grabbing shrink-0"
                          >
                            <GripVertical className="w-3.5 h-3.5" />
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedBlockId(block.id)}
                            className="text-left min-w-0 flex-1 cursor-pointer space-y-0.5"
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                                {lang === 'id' ? blockMeta.labelId : blockMeta.labelEn}
                              </span>
                              <span className="font-mono text-[10px] text-slate-400">
                                · [{block.type}]
                              </span>
                            </div>
                            <div className="text-xs font-semibold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                              {block.heading || (lang === 'id' ? blockMeta.labelId : blockMeta.labelEn)}
                            </div>
                            {block.subheading && (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-normal break-words leading-snug">
                                {block.subheading}
                              </div>
                            )}
                          </button>
                        </div>
                        <div className="mt-2 pt-1.5 border-t border-slate-100 dark:border-[#1F2430] flex items-center justify-between lg:justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedBlockId(block.id);
                              setMobileCanvasPane('inspector');
                            }}
                            className="lg:hidden inline-flex items-center gap-1 px-2 py-1 rounded-md bg-blue-600/10 text-blue-700 dark:text-blue-300 text-[11px] font-semibold cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => moveBlock(index, -1)}
                              disabled={index === 0}
                              aria-label={`Naikkan blok ${block.heading}`}
                              className="p-1.5 lg:p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveBlock(index, 1)}
                              disabled={index === activeCanvasBlocks.length - 1}
                              aria-label={`Turunkan blok ${block.heading}`}
                              className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDuplicateBlock(index)}
                              aria-label={`Duplikasi blok ${block.heading}`}
                              className="p-1 text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateBlocks(
                                  activeCanvasBlocks.map((b) =>
                                    b.id === block.id ? { ...b, visible: !b.visible } : b
                                  )
                                )
                              }
                              aria-label={block.visible ? 'Sembunyikan blok' : 'Tampilkan blok'}
                              className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                            >
                              {block.visible ? (
                                <Eye className="w-3 h-3" />
                              ) : (
                                <EyeOff className="w-3 h-3" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateBlocks(activeCanvasBlocks.filter((b) => b.id !== block.id))
                              }
                              aria-label={`Hapus blok ${block.heading}`}
                              className="p-1.5 lg:p-1 text-red-500 hover:text-red-700 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-[#232732] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div>
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                      {lang === 'id'
                        ? 'Tambah Blok (Klik / Seret / Pratinjau)'
                        : 'Add Block (Click / Drag / Preview)'}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                      {lang === 'id'
                        ? 'Arahkan kursor atau klik ikon mata untuk melihat pratinjau blok sebelum ditempel.'
                        : 'Hover or click the eye icon to preview any block before inserting.'}
                    </p>
                  </div>
                </div>

                {/* Studio Block Search Input */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    data-testid="studio-block-search-input"
                    aria-label={lang === 'id' ? 'Cari blok berdasarkan nama atau deskripsi' : 'Search blocks by name or description'}
                    value={blockSearchQuery}
                    onChange={(e) => setBlockSearchQuery(e.target.value)}
                    placeholder={
                      lang === 'id'
                        ? 'Cari blok (mis. pencarian, header, harga, peta)...'
                        : 'Search blocks (e.g. search, header, pricing, map)...'
                    }
                    className="w-full pl-8 pr-8 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
                  />
                  {blockSearchQuery && (
                    <button
                      type="button"
                      aria-label={lang === 'id' ? 'Hapus pencarian blok' : 'Clear block search'}
                      onClick={() => setBlockSearchQuery('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {(() => {
                  const filteredBlocks = filterBlockCatalog(blockSearchQuery, lang, false);
                  if (filteredBlocks.length === 0) {
                    return (
                      <div className="p-3.5 rounded-xl border border-dashed border-slate-200 dark:border-[#2A303E] text-center space-y-2">
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {lang === 'id'
                            ? `Tidak ada blok yang cocok dengan "${blockSearchQuery}".`
                            : `No blocks match "${blockSearchQuery}".`}
                        </p>
                        <button
                          type="button"
                          onClick={() => setBlockSearchQuery('')}
                          className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          {lang === 'id' ? 'Tampilkan Semua Blok' : 'Show All Blocks'}
                        </button>
                      </div>
                    );
                  }
                  return (
                    <div
                      className={`grid gap-2 ${
                        resolveAdaptivePaletteGridCols(leftPaneWidth) === 3
                          ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                          : resolveAdaptivePaletteGridCols(leftPaneWidth) === 2
                            ? 'grid-cols-1 sm:grid-cols-2'
                            : 'grid-cols-1'
                      }`}
                    >
                      {filteredBlocks.map((tpl) => {
                        const label = lang === 'id' ? tpl.labelId : tpl.labelEn;
                        const summary = lang === 'id' ? tpl.summaryId : tpl.summaryEn;
                        const isHovered = hoveredBlockPreview?.type === tpl.type;
                        return (
                          <div
                            key={tpl.type}
                            draggable
                            onDragStart={(e) => {
                              setHoveredBlockPreview(null);
                              e.dataTransfer.effectAllowed = 'copy';
                              e.dataTransfer.setData('application/x-vz-block-type', tpl.type);
                            }}
                            onMouseEnter={(e) => {
                              cancelHideHoverPreview();
                              const rect = e.currentTarget.getBoundingClientRect();
                              setHoveredBlockPreview({
                                type: tpl.type,
                                top: rect.top,
                                left: leftPaneWidth + 14,
                              });
                            }}
                            onMouseLeave={() => {
                              scheduleHideHoverPreview();
                            }}
                            className={`group rounded-xl border p-2.5 transition-all flex flex-col justify-between gap-2 ${
                              isHovered
                                ? 'border-blue-500 bg-blue-50/40 dark:bg-blue-950/20 shadow-xs'
                                : 'border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0D1017] hover:border-blue-500'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setHoveredBlockPreview(null);
                                  addBlock(tpl.type);
                                  setMobileCanvasPane('inspector');
                                }}
                                className="text-left flex-1 min-w-0 cursor-pointer space-y-1"
                              >
                                <div className="flex items-start gap-1.5">
                                  <Plus className="w-3.5 h-3.5 mt-0.5 text-blue-600 dark:text-blue-400 shrink-0" />
                                  <span className="text-xs font-semibold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                                    {label}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-normal break-words leading-snug pl-5">
                                  {summary}
                                </p>
                              </button>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setHoveredBlockPreview(null);
                                  setModalPreviewBlockType(tpl.type);
                                }}
                                title={
                                  lang === 'id'
                                    ? `Pratinjau blok ${label}`
                                    : `Preview ${label} block`
                                }
                                aria-label={
                                  lang === 'id'
                                    ? `Pratinjau blok ${label}`
                                    : `Preview ${label} block`
                                }
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#161A23] text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 hover:border-blue-500 shrink-0 cursor-pointer transition-colors"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* LEFT INTERACTIVE SPLITTER (<-> col-resize) */}
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label={
                lang === 'id'
                  ? 'Geser untuk mengubah lebar panel blok kiri (Klik ganda untuk reset)'
                  : 'Drag to resize left block panel (Double-click to reset)'
              }
              aria-valuenow={leftPaneWidth}
              aria-valuemin={220}
              aria-valuemax={560}
              tabIndex={0}
              title={
                lang === 'id'
                  ? 'Seret ke kiri/kanan untuk ubah lebar panel blok (<->) · Klik 2x untuk reset'
                  : 'Drag left/right to resize block panel (<->) · Double-click to reset'
              }
              onPointerDown={(e) => {
                e.preventDefault();
                setHoveredBlockPreview(null);
                dragOriginRef.current = {
                  side: 'left',
                  startX: e.clientX,
                  startLeftW: leftPaneWidth,
                  startRightW: rightPaneWidth,
                };
                setResizingSide('left');
              }}
              onDoubleClick={() => {
                setLeftPaneWidth(DEFAULT_LEFT_PANE_WIDTH);
                try {
                  window.localStorage.setItem(
                    'vz_studio_left_pane_w',
                    String(DEFAULT_LEFT_PANE_WIDTH)
                  );
                } catch {
                  // ignore
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                  e.preventDefault();
                  const delta = e.key === 'ArrowRight' ? 16 : -16;
                  const next = clampStudioPaneWidth(leftPaneWidth + delta, 'left', rightPaneWidth);
                  setLeftPaneWidth(next);
                }
              }}
              className={`hidden lg:flex w-2.5 shrink-0 cursor-col-resize select-none items-center justify-center relative group transition-colors ${
                resizingSide === 'left'
                  ? 'bg-blue-600/20 dark:bg-blue-500/25'
                  : 'bg-slate-200/70 dark:bg-[#1B1F2A] hover:bg-blue-500/20 dark:hover:bg-blue-500/25'
              }`}
            >
              <div
                className={`w-[2px] h-full transition-colors ${
                  resizingSide === 'left'
                    ? 'bg-blue-600 dark:bg-blue-400'
                    : 'bg-slate-300 dark:bg-[#232732] group-hover:bg-blue-500 dark:group-hover:bg-blue-400'
                }`}
              />
              {/* Visible <-> Grip Pill on Center of Splitter */}
              <div
                className={`absolute z-20 px-1 py-1.5 rounded-md border text-[9px] font-mono leading-none flex flex-col items-center gap-0.5 shadow-xs transition-all ${
                  resizingSide === 'left'
                    ? 'bg-blue-600 border-blue-500 text-white scale-105'
                    : 'bg-white dark:bg-[#181C26] border-slate-300 dark:border-[#2F3647] text-slate-500 dark:text-slate-300 group-hover:border-blue-500 group-hover:text-blue-600 dark:group-hover:text-blue-400'
                }`}
              >
                <span>↔</span>
              </div>
            </div>

            {/* Center Live Preview Frame (flex-1 min-w-0 automatically resizes when left/right splitters move) */}
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const paletteType = e.dataTransfer.getData('application/x-vz-block-type') as BlockType;
                if (paletteType) {
                  e.preventDefault();
                  addBlock(paletteType);
                }
              }}
              className={`${
                mobileCanvasPane === 'preview' ? 'flex-1 block' : 'hidden lg:block lg:flex-1'
              } min-w-0 bg-slate-100 dark:bg-[#080A0E] overflow-y-auto p-3 sm:p-6 space-y-3 sm:space-y-4`}
            >
              {activeCanvasBlocks.length === 0 &&
                !(site.customCode?.enabled && site.customCode?.fullPageMode) && (
                  <div
                    className={`mx-auto ${frameWidthClass} p-4 rounded-xl border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] flex flex-col sm:flex-row sm:items-center justify-between gap-3`}
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        {activeSubPage
                          ? `Kanvas /${activeSubPage.slug} Masih Kosong (0 Blok)`
                          : lang === 'id'
                            ? 'Kanvas Kosong DIY (0 Blok)'
                            : 'Blank DIY Canvas (0 Blocks)'}
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                        {lang === 'id'
                          ? 'Mulai susun halaman bebas dari nol: tambahkan blok visual, kotak pencarian internal situs, atau kode HTML/CSS/JS murni.'
                          : 'Compose freely from zero: add your first visual block, internal site search box, or switch to pure HTML/CSS/JS.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => addBlock('hero')}
                        className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{lang === 'id' ? 'Blok Hero' : 'Hero Block'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => addBlock('site_search')}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#2A303E] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-blue-500 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Search className="w-3.5 h-3.5" />
                        <span>{lang === 'id' ? 'Kotak Pencarian' : 'Site Search'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => addBlock('theme_switcher')}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#2A303E] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-blue-500 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Monitor className="w-3.5 h-3.5" />
                        <span>{lang === 'id' ? 'Pengalih Tema' : 'Theme Switcher'}</span>
                      </button>
                      {site.service === 'blog' && (
                        <button
                          type="button"
                          onClick={() => {
                            addBlock('blog_feed');
                            setStudioTab('posts');
                          }}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#2A303E] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-blue-500 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {lang === 'id' ? 'Tulis Artikel Pertama' : 'Write First Post'}
                        </button>
                      )}
                      {site.service === 'business' && (
                        <button
                          type="button"
                          onClick={() => {
                            addBlock('catalog');
                            setStudioTab('products');
                          }}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#2A303E] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-blue-500 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {lang === 'id' ? 'Tambah Produk Pertama' : 'Add First Product'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setStudioTab('code')}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#2A303E] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-blue-500 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Code2 className="w-3.5 h-3.5" />
                        <span>{lang === 'id' ? 'Editor HTML/CSS/JS' : 'Code Studio'}</span>
                      </button>
                    </div>
                  </div>
                )}

              <div
                className={`mx-auto transition-all duration-150 ${frameWidthClass} rounded-xl border border-slate-200 dark:border-[#232732] overflow-hidden shadow-xs`}
              >
                <TenantSiteRenderer
                  site={site}
                  compactFrame
                  forcedViewport={viewport}
                  initialPageSlug={activeSubPage?.slug ?? null}
                  onActivePageChange={(nextSlug) => {
                    if (!nextSlug) {
                      setActivePageId('home');
                      setSelectedBlockId(site.blocks[0]?.id ?? '');
                    } else {
                      const found = sitePages.find(
                        (p) => p.slug.toLowerCase() === nextSlug.toLowerCase()
                      );
                      if (found) {
                        setActivePageId(found.id);
                        setSelectedBlockId(found.blocks[0]?.id ?? '');
                      }
                    }
                  }}
                />
              </div>
            </div>

            {/* RIGHT INTERACTIVE SPLITTER (<-> col-resize) */}
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label={
                lang === 'id'
                  ? 'Geser untuk mengubah lebar panel inspektor kanan (Klik ganda untuk reset)'
                  : 'Drag to resize right inspector panel (Double-click to reset)'
              }
              aria-valuenow={rightPaneWidth}
              aria-valuemin={240}
              aria-valuemax={560}
              tabIndex={0}
              title={
                lang === 'id'
                  ? 'Seret ke kiri/kanan untuk ubah lebar panel inspektor (<->) · Klik 2x untuk reset'
                  : 'Drag left/right to resize inspector panel (<->) · Double-click to reset'
              }
              onPointerDown={(e) => {
                e.preventDefault();
                dragOriginRef.current = {
                  side: 'right',
                  startX: e.clientX,
                  startLeftW: leftPaneWidth,
                  startRightW: rightPaneWidth,
                };
                setResizingSide('right');
              }}
              onDoubleClick={() => {
                setRightPaneWidth(DEFAULT_RIGHT_PANE_WIDTH);
                try {
                  window.localStorage.setItem(
                    'vz_studio_right_pane_w',
                    String(DEFAULT_RIGHT_PANE_WIDTH)
                  );
                } catch {
                  // ignore
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                  e.preventDefault();
                  const delta = e.key === 'ArrowLeft' ? 16 : -16;
                  const next = clampStudioPaneWidth(rightPaneWidth + delta, 'right', leftPaneWidth);
                  setRightPaneWidth(next);
                }
              }}
              className={`hidden lg:flex w-2.5 shrink-0 cursor-col-resize select-none items-center justify-center relative group transition-colors ${
                resizingSide === 'right'
                  ? 'bg-blue-600/20 dark:bg-blue-500/25'
                  : 'bg-slate-200/70 dark:bg-[#1B1F2A] hover:bg-blue-500/20 dark:hover:bg-blue-500/25'
              }`}
            >
              <div
                className={`w-[2px] h-full transition-colors ${
                  resizingSide === 'right'
                    ? 'bg-blue-600 dark:bg-blue-400'
                    : 'bg-slate-300 dark:bg-[#232732] group-hover:bg-blue-500 dark:group-hover:bg-blue-400'
                }`}
              />
              {/* Visible <-> Grip Pill on Center of Splitter */}
              <div
                className={`absolute z-20 px-1 py-1.5 rounded-md border text-[9px] font-mono leading-none flex flex-col items-center gap-0.5 shadow-xs transition-all ${
                  resizingSide === 'right'
                    ? 'bg-blue-600 border-blue-500 text-white scale-105'
                    : 'bg-white dark:bg-[#181C26] border-slate-300 dark:border-[#2F3647] text-slate-500 dark:text-slate-300 group-hover:border-blue-500 group-hover:text-blue-600 dark:group-hover:text-blue-400'
                }`}
              >
                <span>↔</span>
              </div>
            </div>

            {/* Right Inspector Panel (Resizable on Desktop) */}
            <div
              style={{
                ['--vz-right-pane-w' as string]: `${rightPaneWidth}px`,
              }}
              className={`${
                mobileCanvasPane === 'inspector' ? 'flex-1 lg:flex-none block' : 'hidden lg:block'
              } w-full lg:w-[var(--vz-right-pane-w)] shrink-0 bg-white dark:bg-[#13161C] overflow-y-auto p-3.5 sm:p-4 space-y-5`}
            >
            {selectedBlock ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                    {lang === 'id' ? 'Inspektor Blok' : 'Block Inspector'}
                  </h3>
                  <span className="font-mono text-[11px] text-blue-600 dark:text-blue-400">
                    {selectedBlock.type}
                  </span>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Eyebrow / Label Atas
                  </label>
                  <input
                    type="text"
                    value={selectedBlock.eyebrow ?? ''}
                    onFocus={() => {
                      focusedFieldKeyRef.current = `block:${selectedBlock.id}:eyebrow`;
                    }}
                    onBlur={() => {
                      focusedFieldKeyRef.current = null;
                    }}
                    onChange={(e) => updateSelectedBlock({ eyebrow: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Judul Bagian
                  </label>
                  <input
                    type="text"
                    aria-label="Judul Bagian"
                    value={selectedBlock.heading}
                    onFocus={() => {
                      focusedFieldKeyRef.current = `block:${selectedBlock.id}:heading`;
                    }}
                    onBlur={() => {
                      focusedFieldKeyRef.current = null;
                    }}
                    onChange={(e) => updateSelectedBlock({ heading: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Subjudul / Deskripsi
                  </label>
                  <textarea
                    rows={3}
                    value={selectedBlock.subheading ?? ''}
                    onFocus={() => {
                      focusedFieldKeyRef.current = `block:${selectedBlock.id}:subheading`;
                    }}
                    onBlur={() => {
                      focusedFieldKeyRef.current = null;
                    }}
                    onChange={(e) => updateSelectedBlock({ subheading: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
                  />
                </div>

                {(selectedBlock.type === 'hero' || selectedBlock.type === 'richtext') && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {lang === 'id' ? 'Gambar Blok (opsional)' : 'Block Image (optional)'}
                      </label>
                      <button
                        type="button"
                        onClick={() => setStudioTab('media')}
                        className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        {lang === 'id' ? 'Unggah / Pilih Media' : 'Upload / Pick Media'}
                      </button>
                    </div>
                    <input
                      type="text"
                      value={selectedBlock.imageUrl ?? ''}
                      onChange={(e) => updateSelectedBlock({ imageUrl: e.target.value })}
                      placeholder="/api/media/... atau https://..."
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                )}

                {(selectedBlock.type === 'hero' ||
                  selectedBlock.type === 'cta' ||
                  selectedBlock.type === 'custom_header') && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                        Label Tombol CTA
                      </label>
                      <input
                        type="text"
                        value={selectedBlock.ctaLabel ?? ''}
                        onChange={(e) => updateSelectedBlock({ ctaLabel: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                        URL CTA
                      </label>
                      <input
                        type="text"
                        value={selectedBlock.ctaHref ?? ''}
                        onChange={(e) => updateSelectedBlock({ ctaHref: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                )}

                {selectedBlock.type === 'custom_header' && (
                  <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-[#232732]">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                        Gaya Menu Navigasi Blok
                      </label>
                      <select
                        value={selectedBlock.navStyle ?? 'hybrid_responsive'}
                        onChange={(e) =>
                          updateSelectedBlock({
                            navStyle: e.target.value as
                              | 'hybrid_responsive'
                              | 'inline_dropdown'
                              | 'hamburger'
                              | 'kebab_dots',
                          })
                        }
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
                      >
                        <option value="hybrid_responsive">Hibrida (Baris Desktop + Mobile)</option>
                        <option value="inline_dropdown">Baris &amp; Dropdown Bertingkat</option>
                        <option value="hamburger">Hamburger (Garis 3)</option>
                        <option value="kebab_dots">Kebab (Titik 3)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                        Tombol Pemicu Mobile
                      </label>
                      <select
                        value={selectedBlock.mobileTriggerStyle ?? 'hamburger'}
                        onChange={(e) =>
                          updateSelectedBlock({
                            mobileTriggerStyle: e.target.value as
                              | 'hamburger'
                              | 'kebab_dots'
                              | 'both',
                          })
                        }
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
                      >
                        <option value="hamburger">Hamburger (Garis 3)</option>
                        <option value="kebab_dots">Kebab (Titik 3)</option>
                        <option value="both">Keduanya (Garis 3 + Titik 3)</option>
                      </select>
                    </div>
                  </div>
                )}

                {selectedBlock.type === 'custom_footer' && (
                  <div className="pt-2 border-t border-slate-200 dark:border-[#232732]">
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                      Teks Hak Cipta / Baris Bawah Footer
                    </label>
                    <input
                      type="text"
                      value={selectedBlock.body ?? ''}
                      onChange={(e) => updateSelectedBlock({ body: e.target.value })}
                      placeholder="© 2026 Nama Brand Anda"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                )}

                {selectedBlock.type === 'file_converter' && (
                  <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-[#232732]">
                    <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      Pengaturan Add-on VZ Converter (<span className="font-mono text-blue-600 dark:text-blue-400">convert.vz.gay</span>)
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                          Format Asal Default
                        </label>
                        <select
                          value={selectedBlock.converterSourceFormat ?? 'PNG'}
                          onChange={(e) =>
                            updateSelectedBlock({ converterSourceFormat: e.target.value })
                          }
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs"
                        >
                          {['PNG', 'JPG', 'WEBP', 'CSV', 'JSON', 'MARKDOWN', 'HTML', 'BASE64', 'DOCX', 'PDF', 'MP4'].map(
                            (fmt) => (
                              <option key={fmt} value={fmt}>
                                {fmt}
                              </option>
                            )
                          )}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                          Format Tujuan Default
                        </label>
                        <select
                          value={selectedBlock.converterTargetFormat ?? 'WEBP'}
                          onChange={(e) =>
                            updateSelectedBlock({ converterTargetFormat: e.target.value })
                          }
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs"
                        >
                          {['WEBP', 'PNG', 'JPG', 'JSON', 'CSV', 'HTML', 'TXT', 'BASE64', 'SHA-256', 'PDF', 'DOCX', 'MP3'].map(
                            (fmt) => (
                              <option key={fmt} value={fmt}>
                                {fmt}
                              </option>
                            )
                          )}
                        </select>
                      </div>
                    </div>
                    <label className="inline-flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(selectedBlock.converterLockPreset)}
                        onChange={(e) =>
                          updateSelectedBlock({ converterLockPreset: e.target.checked })
                        }
                      />
                      <span>Kunci pasangan format (untuk halaman SEO /$page spesifik)</span>
                    </label>
                    <p className="p-2.5 rounded-lg border border-blue-200 dark:border-blue-900/50 bg-blue-50/50 dark:bg-blue-950/20 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      Koneksi ke API <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">convert.vz.gay</span> diatur secara otomatis oleh sistem internal vz.gay (fitur konversi dokumen cloud sedang dalam tahap Coming Soon).
                    </p>
                  </div>
                )}

                {selectedBlock.type === 'site_search' && (
                  <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-[#232732]">
                    <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      Pengaturan Pencarian Internal ({site.hostname})
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                        Teks Placeholder Kotak Cari
                      </label>
                      <input
                        type="text"
                        value={selectedBlock.searchPlaceholder ?? ''}
                        onChange={(e) =>
                          updateSelectedBlock({ searchPlaceholder: e.target.value })
                        }
                        placeholder={`Cari di ${site.hostname}...`}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedBlock.searchIncludePages !== false}
                          onChange={(e) =>
                            updateSelectedBlock({ searchIncludePages: e.target.checked })
                          }
                        />
                        <span>Indeks Beranda &amp; Halaman /$page (+ Blok)</span>
                      </label>
                      <label className="flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedBlock.searchIncludePosts !== false}
                          onChange={(e) =>
                            updateSelectedBlock({ searchIncludePosts: e.target.checked })
                          }
                        />
                        <span>Indeks Artikel Blog Terbit</span>
                      </label>
                      <label className="flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedBlock.searchIncludeProducts !== false}
                          onChange={(e) =>
                            updateSelectedBlock({ searchIncludeProducts: e.target.checked })
                          }
                        />
                        <span>Indeks Produk Toko Aktif</span>
                      </label>
                    </div>
                  </div>
                )}

                {selectedBlock.type === 'theme_switcher' && (
                  <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-[#232732]">
                    <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      Pengaturan Pengalih Tema (Light / Dark / System)
                    </div>
                    <div className="grid grid-cols-1 gap-2">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                          Gaya Tampilan Tombol Blok
                        </label>
                        <select
                          value={selectedBlock.themeSwitcherStyle ?? 'segmented'}
                          onChange={(e) =>
                            updateSelectedBlock({
                              themeSwitcherStyle: e.target.value as ThemeSwitcherUiStyle,
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
                        >
                          <option value="segmented">Segmented 3-Tombol (Terang · Gelap · Sistem)</option>
                          <option value="dropdown">Dropdown Ringkas (Menu Pilihan)</option>
                          <option value="cycle">Tombol Siklus 1-Klik (Light → Dark → System)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                          Tema Awal Pengunjung Pertama Kali
                        </label>
                        <select
                          value={
                            selectedBlock.themeSwitcherDefaultMode ??
                            site.advancedDesign?.visitorThemeDefaultMode ??
                            'site_default'
                          }
                          onChange={(e) => {
                            const nextMode = e.target.value as ThemeSwitcherDefaultMode;
                            updateSelectedBlock({
                              themeSwitcherDefaultMode: nextMode,
                            });
                            onChangeSite({
                              ...site,
                              advancedDesign: {
                                ...DEFAULT_ADVANCED_DESIGN,
                                ...(site.advancedDesign ?? {}),
                                visitorThemeDefaultMode: nextMode,
                              },
                            });
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
                        >
                          <option value="site_default">
                            Ikuti Tema Bawaan Pemilik Situs ({site.theme.surfaceMode.toUpperCase()})
                          </option>
                          <option value="system">
                            Default ke Sistem OS Pengunjung (prefers-color-scheme)
                          </option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedBlock.themeSwitcherShowLabels !== false}
                          onChange={(e) =>
                            updateSelectedBlock({ themeSwitcherShowLabels: e.target.checked })
                          }
                        />
                        <span>Tampilkan Label Teks Mode (Terang / Gelap / Sistem)</span>
                      </label>
                      <label className="flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedBlock.themeSwitcherShowSystemHint !== false}
                          onChange={(e) =>
                            updateSelectedBlock({ themeSwitcherShowSystemHint: e.target.checked })
                          }
                        />
                        <span>Tampilkan Indikator Status Aktif &amp; Penyimpanan Subdomain</span>
                      </label>
                    </div>

                    <div className="pt-2 border-t border-slate-200 dark:border-[#232732] space-y-2">
                      <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                        Penempatan Tambahan di Situs ({site.hostname})
                      </div>
                      <label className="flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(site.advancedDesign?.showHeaderThemeSwitcher)}
                          onChange={(e) =>
                            onChangeSite({
                              ...site,
                              advancedDesign: {
                                ...DEFAULT_ADVANCED_DESIGN,
                                ...(site.advancedDesign ?? {}),
                                showHeaderThemeSwitcher: e.target.checked,
                              },
                            })
                          }
                        />
                        <span>Tampilkan Tombol Tema di Header Situs</span>
                      </label>
                      {site.advancedDesign?.showHeaderThemeSwitcher && (
                        <div className="pl-5">
                          <select
                            value={site.advancedDesign?.headerThemeSwitcherStyle ?? 'cycle'}
                            onChange={(e) =>
                              onChangeSite({
                                ...site,
                                advancedDesign: {
                                  ...DEFAULT_ADVANCED_DESIGN,
                                  ...(site.advancedDesign ?? {}),
                                  headerThemeSwitcherStyle: e.target.value as ThemeSwitcherUiStyle,
                                },
                              })
                            }
                            className="w-full px-2 py-1 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-[11px] text-slate-900 dark:text-white"
                          >
                            <option value="cycle">Header: Tombol Siklus 1-Klik</option>
                            <option value="segmented">Header: Segmented 3-Tombol</option>
                            <option value="dropdown">Header: Dropdown Ringkas</option>
                          </select>
                        </div>
                      )}

                      <label className="flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(site.advancedDesign?.showFloatingThemeSwitcher)}
                          onChange={(e) =>
                            onChangeSite({
                              ...site,
                              advancedDesign: {
                                ...DEFAULT_ADVANCED_DESIGN,
                                ...(site.advancedDesign ?? {}),
                                showFloatingThemeSwitcher: e.target.checked,
                              },
                            })
                          }
                        />
                        <span>Tampilkan Tombol Mengambang di Pojok Layar</span>
                      </label>
                      {site.advancedDesign?.showFloatingThemeSwitcher && (
                        <div className="pl-5 grid grid-cols-2 gap-1.5">
                          <select
                            value={site.advancedDesign?.floatingThemeSwitcherPosition ?? 'bottom_right'}
                            onChange={(e) =>
                              onChangeSite({
                                ...site,
                                advancedDesign: {
                                  ...DEFAULT_ADVANCED_DESIGN,
                                  ...(site.advancedDesign ?? {}),
                                  floatingThemeSwitcherPosition: e.target
                                    .value as FloatingThemeSwitcherPosition,
                                },
                              })
                            }
                            className="w-full px-2 py-1 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-[11px] text-slate-900 dark:text-white"
                          >
                            <option value="bottom_right">Pojok Kanan Bawah</option>
                            <option value="bottom_left">Pojok Kiri Bawah</option>
                          </select>
                          <select
                            value={site.advancedDesign?.floatingThemeSwitcherStyle ?? 'cycle'}
                            onChange={(e) =>
                              onChangeSite({
                                ...site,
                                advancedDesign: {
                                  ...DEFAULT_ADVANCED_DESIGN,
                                  ...(site.advancedDesign ?? {}),
                                  floatingThemeSwitcherStyle: e.target.value as ThemeSwitcherUiStyle,
                                },
                              })
                            }
                            className="w-full px-2 py-1 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-[11px] text-slate-900 dark:text-white"
                          >
                            <option value="cycle">Siklus 1-Klik</option>
                            <option value="segmented">Segmented 3-Tombol</option>
                            <option value="dropdown">Dropdown</option>
                          </select>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {selectedBlock.type === 'richtext' && (
                  <MultiModeTextEditor
                    lang={lang}
                    label={lang === 'id' ? 'Konten Blok (Visual / MD / HTML)' : 'Block Content (Visual / MD / HTML)'}
                    value={selectedBlock.body ?? ''}
                    onChange={(nextVal) => updateSelectedBlock({ body: nextVal })}
                    minRows={5}
                    mediaAssets={media}
                  />
                )}

                {selectedBlock.type === 'flipbook' && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                        Transisi Halaman
                      </label>
                      <select
                        value={selectedBlock.flipbookTransition ?? 'curl'}
                        onChange={(e) =>
                          updateSelectedBlock({
                            flipbookTransition: e.target.value as 'curl' | 'fade' | 'zoom' | 'slide',
                          })
                        }
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
                      >
                        <option value="curl">3D Page Curl</option>
                        <option value="slide">Smooth Slide</option>
                        <option value="fade">Cross Fade</option>
                        <option value="zoom">Depth Zoom</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                        Efek Suara Flip
                      </label>
                      <select
                        value={selectedBlock.flipbookSoundEffect ?? 'paper-crisp'}
                        onChange={(e) =>
                          updateSelectedBlock({
                            flipbookSoundEffect: e.target.value as
                              | 'paper-crisp'
                              | 'wood-tap'
                              | 'chime-soft'
                              | 'silent',
                          })
                        }
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
                      >
                        <option value="paper-crisp">Paper Crisp</option>
                        <option value="wood-tap">Wood Tap</option>
                        <option value="chime-soft">Soft Chime</option>
                        <option value="silent">Senyap (Mute)</option>
                      </select>
                    </div>
                  </div>
                )}

                {/* Editable items list for Features / Pricing / FAQ / Testimonials / Flipbook / Quiz / Booking / Calendar */}
                {Array.isArray(selectedBlock.items) && (
                  <div className="pt-2 border-t border-slate-200 dark:border-[#232732] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        Item Blok ({selectedBlock.items.length})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateSelectedBlock({
                            items: [
                              ...(selectedBlock.items ?? []),
                              {
                                id: `it_${Date.now().toString(36)}`,
                                title: 'Item Baru',
                                description: 'Deskripsi singkat item.',
                                meta: selectedBlock.type === 'pricing' ? 'Rp 150.000' : 'Info',
                              },
                            ],
                          })
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Tambah</span>
                      </button>
                    </div>
                    <div className="space-y-2">
                      {selectedBlock.items.map((item, itemIdx) => (
                        <div
                          key={item.id}
                          className="p-2 rounded-lg border border-slate-200 dark:border-[#232732] space-y-1.5"
                        >
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              value={item.title}
                              onChange={(e) => {
                                const nextItems = (selectedBlock.items ?? []).map((it, i) =>
                                  i === itemIdx ? { ...it, title: e.target.value } : it
                                );
                                updateSelectedBlock({ items: nextItems });
                              }}
                              className="flex-1 px-2 py-1 rounded-md border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-[11px] font-medium text-slate-900 dark:text-white"
                            />
                            <button
                              type="button"
                              aria-label={`Hapus item ${item.title}`}
                              onClick={() =>
                                updateSelectedBlock({
                                  items: (selectedBlock.items ?? []).filter((_, i) => i !== itemIdx),
                                })
                              }
                              className="p-1 text-red-500 hover:text-red-700 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                          <input
                            type="text"
                            value={item.meta ?? ''}
                            placeholder="Label / Harga"
                            onChange={(e) => {
                              const nextItems = (selectedBlock.items ?? []).map((it, i) =>
                                i === itemIdx ? { ...it, meta: e.target.value } : it
                              );
                              updateSelectedBlock({ items: nextItems });
                            }}
                            className="w-full px-2 py-1 rounded-md border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-[11px] text-slate-700 dark:text-slate-300"
                          />
                          <textarea
                            rows={2}
                            value={item.description}
                            onChange={(e) => {
                              const nextItems = (selectedBlock.items ?? []).map((it, i) =>
                                i === itemIdx ? { ...it, description: e.target.value } : it
                              );
                              updateSelectedBlock({ items: nextItems });
                            }}
                            className="w-full px-2 py-1 rounded-md border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-[11px] text-slate-700 dark:text-slate-300"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'id'
                    ? 'Pilih blok di tab Struktur Blok untuk menyunting teks & tata letak.'
                    : 'Select a block in Block Layers to edit its text and layout.'}
                </p>
                <button
                  type="button"
                  onClick={() => setMobileCanvasPane('layers')}
                  className="lg:hidden min-h-[40px] w-full px-3 py-2 rounded-lg border border-blue-200 dark:border-blue-800/70 bg-blue-50/70 dark:bg-blue-950/30 text-xs font-semibold text-blue-700 dark:text-blue-300 cursor-pointer"
                >
                  {lang === 'id' ? 'Buka Struktur & Tambah Blok' : 'Open Block Layers & Add Block'}
                </button>
              </div>
            )}

            {/* Quick Theme Controls */}
            <div className="pt-4 border-t border-slate-200 dark:border-[#232732] space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                  Tema &amp; Tampilan Situs
                </h3>
                <button
                  type="button"
                  onClick={() => setStudioTab('templates')}
                  className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Semua Template
                </button>
              </div>

              <div>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1.5">
                  Warna Aksen &amp; Picker
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {ACCENT_PRESETS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Pilih aksen ${hex}`}
                      onClick={() =>
                        onChangeSite({ ...site, theme: { ...site.theme, accentHex: hex } })
                      }
                      className={`w-6 h-6 rounded-full cursor-pointer border-2 ${
                        site.theme.accentHex.toUpperCase() === hex.toUpperCase()
                          ? 'border-slate-900 dark:border-white scale-110'
                          : 'border-transparent'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
                <div className="mt-2 flex items-center gap-1.5">
                  <input
                    type="color"
                    aria-label="Pemilih warna aksen kustom"
                    value={
                      /^#[0-9A-Fa-f]{6}$/.test(site.theme.accentHex)
                        ? site.theme.accentHex
                        : '#2563EB'
                    }
                    onChange={(e) =>
                      onChangeSite({
                        ...site,
                        theme: { ...site.theme, accentHex: e.target.value.toUpperCase() },
                      })
                    }
                    className="w-8 h-8 rounded border border-slate-200 dark:border-[#2A303E] bg-transparent cursor-pointer shrink-0"
                  />
                  <input
                    type="text"
                    aria-label="Input kode HEX warna aksen"
                    value={site.theme.accentHex}
                    onChange={(e) =>
                      onChangeSite({
                        ...site,
                        theme: { ...site.theme, accentHex: e.target.value },
                      })
                    }
                    placeholder="#2563EB"
                    className="flex-1 min-w-0 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setStudioTab('templates')}
                  className="mt-1.5 w-full py-1.5 px-2.5 rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50/60 dark:bg-blue-950/30 text-[11px] font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100/70 cursor-pointer text-center"
                >
                  Buka Studio Warna RGBA/CMYK &amp; 18 Font →
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onChangeSite({
                      ...site,
                      theme: { ...site.theme, surfaceMode: 'light' },
                    })
                  }
                  className={`py-1.5 px-2.5 rounded-lg border text-xs font-medium cursor-pointer ${
                    site.theme.surfaceMode === 'light'
                      ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                      : 'border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Terang
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangeSite({
                      ...site,
                      theme: { ...site.theme, surfaceMode: 'dark' },
                    })
                  }
                  className={`py-1.5 px-2.5 rounded-lg border text-xs font-medium cursor-pointer ${
                    site.theme.surfaceMode === 'dark'
                      ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                      : 'border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Gelap
                </button>
              </div>
            </div>
          </div>
          </div>
        </div>
      )}

      {/* STUDIO TAB 2: TEMPLATES & THEMES GALLERY */}
      {studioTab === 'templates' && (
        <div className="flex-1 overflow-y-auto p-3 sm:p-6">
          <TemplatesThemesPanel
            lang={lang}
            site={site}
            actorEmail={actorEmail}
            getAuthHeaders={getAuthHeaders}
            onMediaUploaded={(asset) => {
              onMediaUploaded(asset);
            }}
            onApplySiteUpdate={(updated, msg, targetTab) => {
              onChangeSite(updated);
              setSelectedBlockId(updated.blocks[0]?.id ?? '');
              if (targetTab === 'canvas' || targetTab === 'code') {
                setStudioTab(targetTab);
              }
              onNotify(msg);
            }}
          />
        </div>
      )}

      {/* STUDIO TAB 2A: DEDICATED SEO & OPEN GRAPH CONFIGURATION PANEL */}
      {studioTab === 'seo' && (
        <div className="flex-1 overflow-y-auto p-3 sm:p-6">
          <SeoConfigPanel
            lang={lang}
            site={site}
            siteMedia={media}
            readOnly={readOnly}
            onChangeSite={applyGuardedSiteChange}
            onSaveNow={(siteToSave) => onSaveSite(siteToSave, siteToSave.status, clientIdRef.current)}
            onNotify={onNotify}
          />
        </div>
      )}

      {/* STUDIO TAB: PER-SITE OPT-IN MODULES, IMPORTER, 5-MODE SHA-256 BACKUP & REST API V1 */}
      {studioTab === 'addons' && (
        <div className="flex-1 overflow-y-auto p-3 sm:p-6">
          <SiteAddonsPanel
            lang={lang}
            site={site}
            onChangeSite={applyGuardedSiteChange}
            onSaveNow={(siteToSave) => {
              const target = siteToSave || site;
              void onSaveSite(target, target.status, clientIdRef.current);
            }}
            onAddOptionalBlock={(blockType) => {
              addBlock(blockType);
              setStudioTab('canvas');
            }}
            onNotify={onNotify}
          />
        </div>
      )}

      {/* STUDIO TAB 2B: ADVANCED CODE STUDIO & LIVE SYNTAX VERIFICATION */}
      {studioTab === 'code' && (
        <div className="flex-1 overflow-y-auto p-3 sm:p-5">
          <CodeStudioPanel
            lang={lang}
            site={site}
            media={media}
            initialFilePath={codeTargetFilePath}
            getAuthHeaders={getAuthHeaders}
            onCreateCowSnapshot={onCreateCowSnapshot}
            onUpdateCustomCode={(nextCode) =>
              applyGuardedSiteChange({ ...site, customCode: nextCode })
            }
            onUpdateSite={(nextSite, toastMsg) => {
              applyGuardedSiteChange(nextSite);
              if (toastMsg) onNotify(toastMsg);
            }}
            onUpdateAdvancedDesign={(nextDesign) =>
              applyGuardedSiteChange({ ...site, advancedDesign: nextDesign })
            }
            onSaveNow={() => {
              void onSaveSite(site, site.status, clientIdRef.current);
            }}
            onSandboxLog={(entry) =>
              setConsoleLogs((prev) => [entry, ...prev].slice(0, 80))
            }
            onInspectElement={(element) => setInspectedElement(element)}
          />
        </div>
      )}

      {/* STUDIO TAB 3: ACCOUNT-WIDE REUSABLE ASSETS & MEDIA MANAGER */}
      {studioTab === 'media' && (
        <div className="flex-1 overflow-y-auto p-3 sm:p-6">
          <MediaLibraryPanel
            key={`studio-media-${mediaSessionVersion ?? 0}`}
            lang={lang}
            siteId={site.id}
            siteHostname={site.hostname}
            media={media}
            sharedWithMe={sharedWithMe}
            storageSummary={storageSummary}
            folders={folders}
            actorEmail={actorEmail}
            mediaSessionVersion={mediaSessionVersion}
            onRetryMediaSession={onRetryMediaSession}
            getAuthHeaders={getAuthHeaders}
            onOpenRecycleBin={onOpenRecycleBin}
            onMediaUploaded={(asset) => {
              onMediaUploaded(asset);
              onNotify(`Aset ${asset.filename} siap digunakan lintas situs.`);
            }}
            onMediaUpdated={onMediaUpdated}
            onMediaDeleted={onMediaDeleted}
            onFoldersChanged={onFoldersChanged}
            onFolderDeleted={onFolderDeleted}
            attachLabel={
              selectedBlock
                ? lang === 'id'
                  ? `Pasang ke ${selectedBlock.type}`
                  : `Attach to ${selectedBlock.type}`
                : undefined
            }
            onAttachImage={(url, filename) => {
              if (selectedBlock) {
                updateSelectedBlock({ imageUrl: url });
                setStudioTab('canvas');
                onNotify(`Aset "${filename}" dipasang ke blok "${selectedBlock.heading}".`);
              }
            }}
          />
        </div>
      )}

      {/* STUDIO TAB 4: GO-BLOG ARTICLE STUDIO (UNLIMITED + FAIR-USE / CUSTOM CAP) */}
      {studioTab === 'posts' && (
        <div className="flex-1 overflow-y-auto p-3 sm:p-6">
          <div className="max-w-5xl mx-auto space-y-4">
            {/* Go-Blog Quota Banner */}
            <div className="p-4 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  {blogLimitCfg.mode === 'unlimited_fair_use'
                    ? lang === 'id'
                      ? 'Kuota Artikel Go-Blog: Unlimited (dengan Batas Wajar Harian)'
                      : 'Go-Blog Quota: Unlimited (with Daily Fair-Use Guard)'
                    : lang === 'id'
                      ? `Kuota Artikel Go-Blog: Maksimal ${blogLimitCfg.maxTotalPosts} Artikel`
                      : `Go-Blog Quota: Fixed Cap ${blogLimitCfg.maxTotalPosts} Articles`}
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {lang === 'id' ? 'Total terbit' : 'Total'}: {site.posts.length}
                  {blogLimitCfg.mode === 'fixed_cap'
                    ? ` / ${blogLimitCfg.maxTotalPosts}`
                    : ' (Unlimited)'}{' '}
                  · {lang === 'id' ? 'Hari ini' : 'Today'}: {currentQuota.postsPublishedToday} /{' '}
                  {blogLimitCfg.dailyFairUseLimit} artikel/hari
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStudioTab('settings')}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1E2330] whitespace-nowrap shrink-0 cursor-pointer"
              >
                {lang === 'id' ? 'Atur Batas Posting' : 'Configure Limit'}
              </button>
            </div>

            {site.status === 'draft' && (
              <div
                role="status"
                className="p-3.5 rounded-xl border border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                    Situs <span className="font-mono font-semibold">{site.hostname}</span> masih berstatus{' '}
                    <strong>DRAF</strong>. Artikel berstatus TERBIT baru akan tampil di subdomain live setelah situs dipublikasikan.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void onSaveSite(site, 'published', clientIdRef.current)}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Publikasikan Situs Sekarang
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                ref={postFormRef}
                onSubmit={handleAddBlogPost}
                className={`lg:col-span-5 p-5 rounded-xl bg-white dark:bg-[#13161C] border ${
                  effectiveEditingPostId
                    ? 'border-blue-500 dark:border-blue-500/80 ring-1 ring-blue-500/20'
                    : 'border-slate-200 dark:border-[#232732]'
                } space-y-3 self-start`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-white truncate">
                      {effectiveEditingPostId
                        ? lang === 'id'
                          ? `Edit Artikel (${site.hostname})`
                          : `Edit Post (${site.hostname})`
                        : `Tulis Artikel Baru (${site.hostname})`}
                    </h3>
                    {effectiveEditingPostId && (
                      <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        <span
                          className={`px-1.5 py-0.5 rounded font-bold uppercase ${
                            activePostForm.status === 'draft'
                              ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                              : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {activePostForm.status === 'draft' ? 'DRAF' : 'TERBIT'}
                        </span>
                        {activePostForm.updatedAt && (
                          <span>Diperbarui {activePostForm.updatedAt.slice(0, 10)}</span>
                        )}
                      </div>
                    )}
                  </div>
                  {effectiveEditingPostId && (
                    <button
                      type="button"
                      onClick={cancelEditPost}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-[#2A303E] text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1E2330] shrink-0 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                      <span>Batal Edit</span>
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  required
                  aria-label="Judul artikel"
                  value={activePostForm.title}
                  onChange={(e) => updatePostFormField({ title: e.target.value })}
                  placeholder="Judul artikel..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
                />
                {effectiveEditingPostId && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[11px] text-slate-500 shrink-0">/post/</span>
                      <input
                        type="text"
                        aria-label="Slug URL artikel"
                        value={activePostForm.slug}
                        onChange={(e) => updatePostFormField({ slug: e.target.value })}
                        placeholder="slug-artikel"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <input
                      type="text"
                      aria-label="Nama penulis artikel"
                      value={activePostForm.authorName}
                      onChange={(e) => updatePostFormField({ authorName: e.target.value })}
                      placeholder="Nama penulis..."
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                )}
                <input
                  type="text"
                  aria-label="Ringkasan SEO artikel"
                  value={activePostForm.excerpt}
                  onChange={(e) => updatePostFormField({ excerpt: e.target.value })}
                  placeholder="Ringkasan singkat (SEO meta description)..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
                />
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>Gambar Sampul (opsional)</span>
                    <button
                      type="button"
                      onClick={() => setStudioTab('media')}
                      className="text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      Unggah WebP/AVIF
                    </button>
                  </div>
                  {media.length > 0 ? (
                    <select
                      aria-label="Pilih gambar sampul artikel"
                      value={activePostForm.imageUrl}
                      onChange={(e) => updatePostFormField({ imageUrl: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
                    >
                      <option value="">Tanpa gambar sampul</option>
                      {activePostForm.imageUrl &&
                        !media.some((m) => m.url === activePostForm.imageUrl) && (
                          <option value={activePostForm.imageUrl}>{activePostForm.imageUrl}</option>
                        )}
                      {media.map((m) => (
                        <option key={m.id} value={m.url}>
                          {m.filename} · {m.folderPath || '/'} ({m.mimeType.replace('image/', '').toUpperCase()})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      aria-label="URL gambar sampul artikel"
                      value={activePostForm.imageUrl}
                      onChange={(e) => updatePostFormField({ imageUrl: e.target.value })}
                      placeholder="URL gambar sampul https://... atau unggah di tab Aset & Media"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white"
                    />
                  )}
                </div>
                <MultiModeTextEditor
                  key={effectiveEditingPostId ?? 'new-blog-post'}
                  id="studio-blog-content-editor"
                  lang={lang}
                  label={lang === 'id' ? 'Konten Artikel (Visual / MD / HTML)' : 'Article Content (Visual / MD / HTML)'}
                  value={activePostForm.content}
                  onChange={(nextVal) => updatePostFormField({ content: nextVal })}
                  placeholder="Isi artikel (mendukung Markdown, gambar, tabel, blok kode, dan HTML)..."
                  minRows={7}
                  mediaAssets={media}
                />
                <input
                  type="text"
                  aria-label="Tag artikel"
                  value={activePostForm.tags}
                  onChange={(e) => updatePostFormField({ tags: e.target.value })}
                  placeholder="Tag dipisah koma (misal: panduan, tutorial)"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
                />

                {postError && (
                  <div
                    role="alert"
                    className="p-2.5 rounded-lg border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300"
                  >
                    {postError}
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={postSaving}
                    onClick={() => void submitBlogPost('draft')}
                    className="py-2 px-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/25 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/40 disabled:opacity-50 text-xs font-semibold cursor-pointer"
                  >
                    {effectiveEditingPostId
                      ? lang === 'id'
                        ? 'Simpan sbg Draf'
                        : 'Save as Draft'
                      : lang === 'id'
                        ? 'Simpan Draf'
                        : 'Save Draft'}
                  </button>
                  <button
                    type="submit"
                    disabled={postSaving}
                    className="flex-1 py-2 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                  >
                    {postSaving
                      ? lang === 'id'
                        ? 'Menyimpan...'
                        : 'Saving...'
                      : effectiveEditingPostId
                        ? lang === 'id'
                          ? 'Simpan & Terbitkan'
                          : 'Save & Publish'
                        : lang === 'id'
                          ? 'Terbitkan Langsung'
                          : 'Publish Now'}
                  </button>
                  {!effectiveEditingPostId && (
                    <button
                      type="button"
                      disabled={postSaving}
                      onClick={() => {
                        if (
                          activePostForm.title.trim().length >= 3 &&
                          activePostForm.content.trim().length >= 5
                        ) {
                          onSchedulePost(
                            site,
                            activePostForm.title.trim(),
                            activePostForm.content.trim(),
                            false
                          );
                          cancelEditPost();
                        }
                      }}
                      className="py-2 px-3 rounded-lg border border-slate-200 dark:border-[#2A303E] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1E2330] disabled:opacity-50 cursor-pointer"
                    >
                      Kirim ke Auto-Post
                    </button>
                  )}
                </div>
              </form>

              <div className="lg:col-span-7 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Daftar Artikel ({site.posts.length})
                  </h3>
                  <a
                    href={`/api/tenant/${encodeURIComponent(site.hostname)}?format=rss`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-xs text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    /rss.xml
                  </a>
                </div>
                {site.posts.length === 0 ? (
                  <div className="p-6 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] text-xs text-slate-500">
                    Belum ada artikel. Gunakan formulir di samping atau jalankan Auto-Post Terjadwal.
                  </div>
                ) : (
                  site.posts.map((post) => {
                    const isBeingEdited = effectiveEditingPostId === post.id;
                    return (
                      <div
                        key={post.id}
                        role="button"
                        tabIndex={0}
                        aria-pressed={isBeingEdited}
                        onClick={() => startEditPost(post.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            startEditPost(post.id);
                          }
                        }}
                        className={`p-4 rounded-xl bg-white dark:bg-[#13161C] border transition-colors flex flex-col sm:flex-row sm:items-start justify-between gap-3 cursor-pointer ${
                          isBeingEdited
                            ? 'border-blue-500 dark:border-blue-500/80 bg-blue-50/40 dark:bg-blue-950/20'
                            : 'border-slate-200 dark:border-[#232732] hover:border-blue-400/70 dark:hover:border-blue-500/50'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                post.status === 'draft'
                                  ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                                  : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                              }`}
                            >
                              {post.status === 'draft' ? 'DRAF' : 'TERBIT'}
                            </span>
                            {isBeingEdited && (
                              <span className="px-1.5 py-0.5 rounded bg-blue-600 text-white text-[10px] font-bold uppercase">
                                SEDANG DIEDIT
                              </span>
                            )}
                            <span>
                              /{post.slug} · {post.source} · {(post.publishedAt ?? post.updatedAt).slice(0, 10)}
                            </span>
                          </div>
                          <div className="mt-1 text-left font-display text-sm font-semibold text-slate-900 dark:text-white">
                            {post.title}
                          </div>
                          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                            {post.excerpt}
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-3">
                            {post.status === 'published' && (
                              <a
                                href={`/preview/${encodeURIComponent(site.hostname)}?post=${encodeURIComponent(post.slug)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1 font-mono text-[11px] text-blue-600 dark:text-blue-400 hover:underline"
                              >
                                <span>Pratinjau Artikel</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                            {post.shortUrl && (
                              <a
                                href={post.shortUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-700 dark:text-emerald-400 hover:underline"
                              >
                                <span>{post.shortUrl}</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              startEditPost(post.id);
                            }}
                            aria-label={`Edit artikel ${post.title}`}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-blue-200 dark:border-blue-800/70 bg-blue-50/70 dark:bg-blue-950/30 text-[11px] font-medium text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-950/50 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={async (e) => {
                              e.stopPropagation();
                              const nextStatus: 'published' | 'draft' =
                                post.status === 'draft' ? 'published' : 'draft';
                              const nowIso = new Date().toISOString();
                              const previousSite = site;
                              const updated: SiteProject = {
                                ...site,
                                posts: site.posts.map((p) =>
                                  p.id === post.id
                                    ? {
                                        ...p,
                                        status: nextStatus,
                                        publishedAt: nextStatus === 'published' ? p.publishedAt ?? nowIso : p.publishedAt,
                                        updatedAt: nowIso,
                                      }
                                    : p
                                ),
                              };
                              onChangeSite(updated);
                              const ok = await onSaveSite(updated, site.status, clientIdRef.current);
                              if (!ok) {
                                onChangeSite(previousSite);
                              }
                            }}
                            className="px-2 py-1 rounded-md border border-slate-200 dark:border-[#2A303E] text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1E2330] cursor-pointer"
                          >
                            {post.status === 'draft' ? 'Terbitkan' : 'Jadikan Draf'}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenShortlink({
                                targetUrl: `https://${site.hostname}/post/${encodeURIComponent(post.slug)}`,
                                title: post.title,
                                siteId: site.id,
                                postId: post.id,
                                existingShortUrl: post.shortUrl,
                              });
                            }}
                            aria-label={`Pendekkan URL imy.li untuk artikel ${post.title}`}
                            className="p-1.5 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 rounded-lg cursor-pointer"
                          >
                            <Link2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={async (e) => {
                              e.stopPropagation();
                              const previousSite = site;
                              const updated = {
                                ...site,
                                posts: site.posts.filter((p) => p.id !== post.id),
                              };
                              onChangeSite(updated);
                              const ok = await onSaveSite(updated, site.status, clientIdRef.current);
                              if (!ok) {
                                onChangeSite(previousSite);
                              } else if (effectiveEditingPostId === post.id) {
                                cancelEditPost();
                              }
                            }}
                            aria-label={`Hapus artikel ${post.title}`}
                            className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STUDIO TAB 5: VZ BUSINESS MARKETPLACE PRODUCTS */}
      {studioTab === 'products' && (
        <div className="flex-1 overflow-y-auto p-3 sm:p-6">
          <div className="max-w-5xl mx-auto space-y-4">
            {site.status === 'draft' && (
              <div
                role="status"
                className="p-3.5 rounded-xl border border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                    Etalase <span className="font-mono font-semibold">{site.hostname}</span> masih berstatus{' '}
                    <strong>DRAF</strong>. Publikasikan situs agar katalog produk tampil di subdomain live.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void onSaveSite(site, 'published', clientIdRef.current)}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Publikasikan Etalase Sekarang
                </button>
              </div>
            )}

            {/* Quick Bar to Jump to Merchant Payment & VZ Pay Configuration */}
            <div className="p-4 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <CreditCard className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="font-display text-xs font-bold text-slate-900 dark:text-white">
                    {lang === 'id'
                      ? 'Pembayaran Mandiri Merchant & VZ Pay (pay.vz.gay · Tripay)'
                      : 'Merchant Self-Managed Payments & VZ Pay (pay.vz.gay · Tripay)'}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {lang === 'id'
                      ? 'Matriks 6 Kanal (QRIS Statis, Bank/E-Wallet, WhatsApp, Link & API Eksternal, COD, VZ Pay Tripay) + 3 Mode Alur Checkout'
                      : '6-Channel Payment Matrix + 3 Buyer Checkout Flow Modes + Frontend API Configurator'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById('merchant-payment-config-section');
                  el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className="px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>{lang === 'id' ? 'Atur Pembayaran & Checkout' : 'Configure Payments & Checkout'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                ref={prodFormRef}
                onSubmit={handleAddProduct}
                className={`lg:col-span-5 p-5 rounded-xl bg-white dark:bg-[#13161C] border ${
                  effectiveEditingProductId
                    ? 'border-emerald-500 dark:border-emerald-500/80 ring-1 ring-emerald-500/20'
                    : 'border-slate-200 dark:border-[#232732]'
                } space-y-3 self-start`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white truncate">
                    {effectiveEditingProductId
                      ? `Edit Produk (${site.hostname})`
                      : `Tambah Produk Etalase (${site.hostname})`}
                  </h3>
                  {effectiveEditingProductId && (
                    <button
                      type="button"
                      onClick={cancelEditProduct}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-[#2A303E] text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1E2330] shrink-0 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                      <span>Batal Edit</span>
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  required
                  value={activeProductForm.name}
                  onChange={(e) => updateProductFormField({ name: e.target.value })}
                  placeholder="Nama produk..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={activeProductForm.sku}
                    onChange={(e) => updateProductFormField({ sku: e.target.value })}
                    placeholder="SKU (opsional)"
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    value={activeProductForm.category}
                    onChange={(e) => updateProductFormField({ category: e.target.value })}
                    placeholder="Kategori"
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={0}
                    value={activeProductForm.price}
                    onChange={(e) => updateProductFormField({ price: e.target.value })}
                    placeholder="Harga (IDR)"
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="number"
                    min={0}
                    value={activeProductForm.stock}
                    onChange={(e) => updateProductFormField({ stock: e.target.value })}
                    placeholder="Stok"
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>Foto Produk (opsional)</span>
                    <button
                      type="button"
                      onClick={() => setStudioTab('media')}
                      className="text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      Unggah WebP/AVIF
                    </button>
                  </div>
                  {media.length > 0 ? (
                    <select
                      aria-label="Pilih foto produk"
                      value={activeProductForm.imageUrl}
                      onChange={(e) => updateProductFormField({ imageUrl: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
                    >
                      <option value="">Tanpa foto produk</option>
                      {activeProductForm.imageUrl &&
                        !media.some((m) => m.url === activeProductForm.imageUrl) && (
                          <option value={activeProductForm.imageUrl}>
                            {activeProductForm.imageUrl}
                          </option>
                        )}
                      {media.map((m) => (
                        <option key={m.id} value={m.url}>
                          {m.filename} · {m.folderPath || '/'} ({m.mimeType.replace('image/', '').toUpperCase()})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={activeProductForm.imageUrl}
                      onChange={(e) => updateProductFormField({ imageUrl: e.target.value })}
                      placeholder="URL foto https://... atau unggah di tab Aset & Media"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white"
                    />
                  )}
                </div>
                <MultiModeTextEditor
                  key={effectiveEditingProductId ?? 'new-product'}
                  id="studio-product-summary-editor"
                  lang={lang}
                  label={lang === 'id' ? 'Deskripsi Produk (Visual / MD / HTML)' : 'Product Description (Visual / MD / HTML)'}
                  value={activeProductForm.summary}
                  onChange={(nextVal) => updateProductFormField({ summary: nextVal })}
                  placeholder="Deskripsi produk, spesifikasi, dan info pengiriman..."
                  minRows={4}
                  mediaAssets={media}
                />
                {prodError && (
                  <div
                    role="alert"
                    className="p-2.5 rounded-lg border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300"
                  >
                    {prodError}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={prodSaving}
                  className="w-full py-2 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  {prodSaving
                    ? 'Menyimpan...'
                    : effectiveEditingProductId
                      ? 'Simpan Perubahan Produk'
                      : 'Tambahkan ke Etalase'}
                </button>
              </form>

              <div className="lg:col-span-7 space-y-3">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Katalog Produk ({site.products.length})
                </h3>
                {site.products.length === 0 ? (
                  <div className="p-6 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] text-xs text-slate-500">
                    Belum ada produk di etalase ini.
                  </div>
                ) : (
                  site.products.map((prod) => {
                    const isEditingProd = effectiveEditingProductId === prod.id;
                    return (
                      <div
                        key={prod.id}
                        role="button"
                        tabIndex={0}
                        aria-pressed={isEditingProd}
                        onClick={() => startEditProduct(prod.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            startEditProduct(prod.id);
                          }
                        }}
                        className={`p-4 rounded-xl bg-white dark:bg-[#13161C] border transition-colors flex flex-col sm:flex-row sm:items-start justify-between gap-3 cursor-pointer ${
                          isEditingProd
                            ? 'border-emerald-500 dark:border-emerald-500/80 bg-emerald-50/40 dark:bg-emerald-950/20'
                            : 'border-slate-200 dark:border-[#232732] hover:border-emerald-400/70 dark:hover:border-emerald-500/50'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                prod.status === 'archived'
                                  ? 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                  : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                              }`}
                            >
                              {prod.status === 'archived' ? 'ARSIP' : 'AKTIF'}
                            </span>
                            {isEditingProd && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold uppercase">
                                SEDANG DIEDIT
                              </span>
                            )}
                            <span>
                              {prod.sku} · {prod.category} · Stok {prod.stock}
                            </span>
                          </div>
                          <div className="mt-1 text-left font-display text-sm font-semibold text-slate-900 dark:text-white">
                            {prod.name}
                          </div>
                          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                            {prod.summary}
                          </p>
                          <div className="mt-2 flex flex-wrap items-center gap-3">
                            <span className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                              Rp {prod.priceIdr.toLocaleString('id-ID')}
                            </span>
                            {prod.shortUrl && (
                              <a
                                href={prod.shortUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1 font-mono text-[11px] text-blue-600 dark:text-blue-400 hover:underline"
                              >
                                <span>{prod.shortUrl}</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              startEditProduct(prod.id);
                            }}
                            aria-label={`Edit produk ${prod.name}`}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/50 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={async (e) => {
                              e.stopPropagation();
                              const previousSite = site;
                              const nextStatus: 'active' | 'archived' =
                                prod.status === 'active' ? 'archived' : 'active';
                              const updated: SiteProject = {
                                ...site,
                                products: site.products.map((p) =>
                                  p.id === prod.id ? { ...p, status: nextStatus } : p
                                ),
                              };
                              onChangeSite(updated);
                              const ok = await onSaveSite(updated, site.status, clientIdRef.current);
                              if (!ok) onChangeSite(previousSite);
                            }}
                            className="px-2 py-1 rounded-md border border-slate-200 dark:border-[#2A303E] text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1E2330] cursor-pointer"
                          >
                            {prod.status === 'active' ? 'Arsipkan' : 'Aktifkan'}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenShortlink({
                                targetUrl: `https://${site.hostname}/product/${encodeURIComponent(
                                  prod.sku.toLowerCase()
                                )}`,
                                title: prod.name,
                                siteId: site.id,
                                productId: prod.id,
                                existingShortUrl: prod.shortUrl,
                              });
                            }}
                            aria-label={`Pendekkan URL imy.li untuk produk ${prod.name}`}
                            className="p-1.5 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 rounded-lg cursor-pointer"
                          >
                            <Link2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={async (e) => {
                              e.stopPropagation();
                              const previousSite = site;
                              const updated = {
                                ...site,
                                products: site.products.filter((p) => p.id !== prod.id),
                              };
                              onChangeSite(updated);
                              const ok = await onSaveSite(updated, site.status, clientIdRef.current);
                              if (!ok) {
                                onChangeSite(previousSite);
                              } else if (effectiveEditingProductId === prod.id) {
                                cancelEditProduct();
                              }
                            }}
                            aria-label={`Hapus produk ${prod.name}`}
                            className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Merchant Payment & Checkout Configuration Panel (6 Matrix + 3 Checkout Modes + VZ Pay Tripay + Frontend API) */}
            <SitePaymentPanel
              lang={lang}
              site={site}
              media={media}
              onUpdatePaymentConfig={(nextPaymentConfig) =>
                onChangeSite({ ...site, paymentConfig: nextPaymentConfig })
              }
              onSaveNow={(overrideConfig) => {
                const updatedSite = overrideConfig
                  ? { ...site, paymentConfig: overrideConfig }
                  : site;
                onChangeSite(updatedSite);
                void onSaveSite(updatedSite, site.status, clientIdRef.current);
              }}
              onOpenMediaTab={() => setStudioTab('media')}
              onNotify={onNotify}
            />
          </div>
        </div>
      )}

      {/* STUDIO TAB 6: FIRST-PARTY ANALYTICS + GA4 / CF */}
      {studioTab === 'analytics' && (
        <div className="flex-1 overflow-y-auto p-3 sm:p-6">
          <SiteAnalyticsPanel
            lang={lang}
            site={site}
            getAuthHeaders={getAuthHeaders}
            onUpdateAnalyticsConfig={(nextCfg) =>
              onChangeSite({ ...site, analyticsConfig: nextCfg })
            }
            onSaveNow={() => {
              void onSaveSite(site);
            }}
            onNotify={onNotify}
          />
        </div>
      )}

      {/* STUDIO TAB 7: MONETIZATION & AD SLOTS (EXTERNAL SANDBOXED + ADS.VZ.GAY COMING SOON) */}
      {studioTab === 'ads' && (
        <div className="flex-1 overflow-y-auto p-3 sm:p-6">
          <SiteAdsPanel
            lang={lang}
            site={site}
            onUpdateAdsConfig={(nextAds) => onChangeSite({ ...site, adsConfig: nextAds })}
            onSaveNow={() => {
              void onSaveSite(site);
            }}
          />
        </div>
      )}

      {/* STUDIO TAB 8: SUBDOMAIN, CUSTOM DOMAINS, BLOG LIMIT & IMY.LI */}
      {studioTab === 'settings' && (
        <div className="flex-1 overflow-y-auto p-3 sm:p-6">
          <div className="max-w-3xl mx-auto space-y-5">
            <div className="p-4 sm:p-6 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-4">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {lang === 'id'
                  ? 'Pengaturan Subdomain Wildcard & Integrasi'
                  : 'Wildcard Subdomain & Integration Settings'}
              </h3>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Situs
                </label>
                <input
                  type="text"
                  value={site.name}
                  onChange={(e) => onChangeSite({ ...site, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Slug Subdomain
                  </label>
                  <input
                    type="text"
                    value={site.slug}
                    onChange={(e) => {
                      const nextSlug = sanitizeSlug(e.target.value);
                      onChangeSite({
                        ...site,
                        slug: nextSlug,
                        hostname: `${nextSlug}.${site.rootDomain}`,
                      });
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Domain Wildcard
                  </label>
                  <select
                    value={site.rootDomain}
                    disabled={domainRules.locked}
                    onChange={(e) => {
                      const nextRoot = e.target.value as WildcardRootDomain;
                      onChangeSite({
                        ...site,
                        rootDomain: nextRoot,
                        hostname: `${site.slug}.${nextRoot}`,
                      });
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-sm text-slate-900 dark:text-white disabled:opacity-70"
                  >
                    {domainRules.allowedDomains.map((d) => (
                      <option key={d} value={d}>
                        .{d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {lang === 'id' ? domainRules.reasonId : domainRules.reasonEn}
              </p>

              <SubdomainAvailabilityStatus
                lang={lang}
                slug={site.slug}
                rootDomain={site.rootDomain}
                service={site.service}
                accountMode={site.accountMode}
                excludeHostname={initialSavedHostname}
                onSelectSuggestion={(altSlug) =>
                  onChangeSite({
                    ...site,
                    slug: altSlug,
                    hostname: `${altSlug}.${site.rootDomain}`,
                  })
                }
              />

              <div className="flex flex-wrap items-center gap-6 pt-2 text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={site.webhookEnabled}
                    onChange={(e) =>
                      onChangeSite({ ...site, webhookEnabled: e.target.checked })
                    }
                  />
                  <span>Aktifkan Webhook Auto-Posting</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={site.rssEnabled}
                    onChange={(e) => onChangeSite({ ...site, rssEnabled: e.target.checked })}
                  />
                  <span>Aktifkan Umpan RSS 2.0</span>
                </label>
              </div>
            </div>

            {/* Shortcut to Dedicated SEO & Open Graph Panel */}
            <div className="p-4 sm:p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Search className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    {lang === 'id'
                      ? 'Panel Khusus SEO, Canonical URL & Open Graph'
                      : 'Dedicated SEO, Canonical URL & Open Graph Panel'}
                  </h3>
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
                  {lang === 'id' ? 'Meta Title:' : 'Meta Title:'}{' '}
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    {site.seoTitle || site.name}
                  </span>{' '}
                  · Canonical:{' '}
                  <span className="font-mono text-[11px]">
                    {site.seoConfig?.canonicalUrl || `https://${site.hostname}/`}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStudioTab('seo')}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" />
                <span>{lang === 'id' ? 'Buka Panel SEO & OG' : 'Open SEO & OG Panel'}</span>
              </button>
            </div>

            {/* Shortcut to Merchant Payment & VZ Pay (Tripay) Configuration */}
            <div className="p-4 sm:p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    {lang === 'id'
                      ? 'Konfigurasi Pembayaran Mandiri Merchant & VZ Pay (pay.vz.gay · Tripay)'
                      : 'Merchant Self-Managed Payments & VZ Pay (pay.vz.gay · Tripay)'}
                  </h3>
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
                  {lang === 'id'
                    ? 'Atur matriks 6 kanal (QRIS Statis, Transfer Bank, WhatsApp, Link & API Eksternal, COD, VZ Pay Tripay) serta 3 mode checkout keranjang.'
                    : 'Configure the 6-channel payment matrix, frontend API endpoint, and 3 buyer checkout flow modes.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStudioTab('products')}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>{lang === 'id' ? 'Buka Panel Pembayaran' : 'Open Payment Panel'}</span>
              </button>
            </div>

            {/* Custom Domains & Custom Subdomains (Root/Apex + Subdomain CNAME + TXT via DoH) */}
            <CustomDomainsPanel
              lang={lang}
              site={site}
              onSiteUpdated={onChangeSite}
              onNotify={onNotify}
              getAuthHeaders={getAuthHeaders}
            />

            {/* Go-Blog Post Limit Policy Card */}
            {site.service === 'blog' && (
              <div className="p-6 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-4">
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    Kebijakan Batas Posting Go-Blog
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Teks artikel sangat ringan sehingga total posting bisa Unlimited dengan batas wajar harian anti-spam, atau Anda bisa mengatur batas total kustom.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeSite({
                        ...site,
                        blogLimitConfig: {
                          ...blogLimitCfg,
                          mode: 'unlimited_fair_use',
                        },
                      })
                    }
                    className={`text-left p-3.5 rounded-lg border text-xs cursor-pointer ${
                      blogLimitCfg.mode === 'unlimited_fair_use'
                        ? 'border-blue-600 bg-blue-600/5 dark:bg-blue-500/10'
                        : 'border-slate-200 dark:border-[#2A303E]'
                    }`}
                  >
                    <div className="font-semibold text-slate-900 dark:text-white">
                      Unlimited + Fair-Use Harian
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      Total artikel tanpa batas, dibatasi per hari agar bebas spam.
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onChangeSite({
                        ...site,
                        blogLimitConfig: {
                          ...blogLimitCfg,
                          mode: 'fixed_cap',
                        },
                      })
                    }
                    className={`text-left p-3.5 rounded-lg border text-xs cursor-pointer ${
                      blogLimitCfg.mode === 'fixed_cap'
                        ? 'border-blue-600 bg-blue-600/5 dark:bg-blue-500/10'
                        : 'border-slate-200 dark:border-[#2A303E]'
                    }`}
                  >
                    <div className="font-semibold text-slate-900 dark:text-white">
                      Batas Total Kustom
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      Tentukan batas maksimal total artikel per blog secara eksplisit.
                    </div>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Batas Wajar Harian (artikel/hari)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={blogLimitCfg.dailyFairUseLimit}
                      onChange={(e) =>
                        onChangeSite({
                          ...site,
                          blogLimitConfig: {
                            ...blogLimitCfg,
                            dailyFairUseLimit: Math.max(1, Math.min(100, Number(e.target.value) || 25)),
                          },
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white"
                    />
                  </div>

                  {blogLimitCfg.mode === 'fixed_cap' && (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Maksimal Total Artikel
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={10000}
                        value={blogLimitCfg.maxTotalPosts}
                        onChange={(e) =>
                          onChangeSite({
                            ...site,
                            blogLimitConfig: {
                              ...blogLimitCfg,
                              maxTotalPosts: Math.max(1, Math.min(10000, Number(e.target.value) || 50)),
                            },
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* imy.li Shortlink Quick Card */}
            <div className="p-6 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Tautan Pendek imy.li (VZ Links)
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {site.shortUrl
                    ? `Aktif: ${site.shortUrl}`
                    : `Pendekkan https://${site.hostname} menjadi tautan ringkas imy.li/... siap bagikan.`}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onOpenShortlink({
                    targetUrl: `https://${site.hostname}`,
                    title: site.name,
                    siteId: site.id,
                    existingShortUrl: site.shortUrl,
                  })
                }
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>{site.shortUrl ? 'Kelola imy.li' : 'Buat Tautan imy.li'}</span>
              </button>
            </div>

            {/* Site Ownership Transfer (All 3 Services: VZ Builder, VZ Business, Go-Blog) */}
            <SiteOwnershipTransferPanel
              lang={lang}
              site={site}
              actorEmail={collaboratorEmail || actorEmail}
              isLocalPreviewRuntime={isLocalPreviewRuntime}
              getAuthHeaders={getAuthHeaders}
              onSiteTransferred={(payload) => {
                onChangeSite(payload.site);
                onSiteTransferred?.(payload);
              }}
              onNotify={onNotify}
            />
          </div>
        </div>
      )}

      {/* BUILT-IN DEVTOOLS & SELF-DEBUGGING DRAWER (AVAILABLE ACROSS ALL 3 SERVICES) */}
      <DevToolsDrawer
        lang={lang}
        site={site}
        media={media}
        consoleLogs={consoleLogs}
        inspectedElement={inspectedElement}
        onClearConsole={() => setConsoleLogs([])}
        onClearInspected={() => setInspectedElement(null)}
        onJumpToCodeFile={(filePath) => {
          setCodeTargetFilePath(filePath);
          setStudioTab('code');
        }}
        onJumpToTab={(tab) => setStudioTab(tab)}
      />

      {/* REAL-TIME COLLABORATION & SHARE MODAL */}
      {showCollabModal && (
        <CollabShareModal
          site={site}
          lang={lang}
          participants={participants}
          currentUserEmail={collaboratorEmail || actorEmail || site.ownerEmail}
          getAuthHeaders={getAuthHeaders}
          onClose={() => setShowCollabModal(false)}
          onCollabUpdated={(nextCollab) => {
            onChangeSite({ ...site, collabShare: nextCollab });
          }}
        />
      )}

      {/* FLOATING HOVER BLOCK PREVIEW POPOVER (OUTSIDE SCROLL CONTAINER) */}
      {studioTab === 'canvas' && hoveredBlockPreview && !modalPreviewBlockType && (
        <BlockHoverPreviewPopover
          lang={lang}
          type={hoveredBlockPreview.type}
          site={site}
          anchorTop={hoveredBlockPreview.top}
          anchorLeft={hoveredBlockPreview.left}
          onMouseEnter={cancelHideHoverPreview}
          onMouseLeave={scheduleHideHoverPreview}
          onInsertBlock={(type) => {
            setHoveredBlockPreview(null);
            addBlock(type);
          }}
          onOpenFullPreview={(type) => {
            setHoveredBlockPreview(null);
            setModalPreviewBlockType(type);
          }}
        />
      )}

      {/* FULL 1:1 LIVE BLOCK PREVIEW MODAL */}
      {modalPreviewBlockType && (
        <BlockLivePreviewModal
          lang={lang}
          initialType={modalPreviewBlockType}
          site={site}
          activePageLabel={activeSubPage ? `/${activeSubPage.slug}` : 'Beranda /'}
          onClose={() => setModalPreviewBlockType(null)}
          onInsertBlock={(type) => {
            addBlock(type);
          }}
        />
      )}
    </div>
  );
}
