'use client';

import { useState } from 'react';
import {
  Archive,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Cloud,
  Code2,
  Copy,
  CreditCard,
  Download,
  FileCode2,
  FileText,
  Hash,
  HelpCircle,
  Image as ImageIcon,
  KeyRound,
  LifeBuoy,
  MapPin,
  MessageSquare,
  Palette,
  Play,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { DEFAULT_ADVANCED_DESIGN } from '@/lib/templates';
import {
  BACKUP_MODE_META,
  buildSiteRestApiV1Response,
  createSiteBackupBundle,
  exportSiteThemeSkin,
  generateSiteRestApiKey,
  importSiteThemeSkin,
  normalizeSiteAddonsConfig,
  parseMultiDocumentImport,
  parseWordPressImport,
  verifyAndRestoreSiteBackup,
} from '@/lib/siteAddonsEngine';
import type {
  BlockType,
  Language,
  MultiCdnProviderId,
  SiteAddonsConfig,
  SiteBackupMode,
  SiteProject,
  SiteRestApiEndpointKey,
  ThemeSwitcherDefaultMode,
} from '@/lib/types';

interface SiteAddonsPanelProps {
  lang: Language;
  site: SiteProject;
  onChangeSite: (updated: SiteProject) => void;
  onSaveNow: (updated?: SiteProject) => void;
  onAddOptionalBlock: (blockType: BlockType) => void;
  onNotify: (message: string) => void;
}

const SAMPLE_WXR_XML = `<?xml version="1.0" encoding="UTF-8" ?>
<rss version="2.0" xmlns:excerpt="http://wordpress.org/export/1.2/excerpt/" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:wp="http://wordpress.org/export/1.2/" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <item>
      <title>Panduan Migrasi &amp; Optimasi Situs Modern</title>
      <dc:creator>Redaksi Situs</dc:creator>
      <wp:post_name>panduan-migrasi-optimasi-situs</wp:post_name>
      <wp:post_type>post</wp:post_type>
      <wp:status>publish</wp:status>
      <category><![CDATA[Tutorial]]></category>
      <category><![CDATA[Ekosistem]]></category>
      <excerpt:encoded><![CDATA[Ringkasan langkah praktis memindahkan artikel WordPress ke Go-Blog secara instan.]]></excerpt:encoded>
      <content:encoded><![CDATA[<h2>Selamat Datang di Artikel Impor</h2><p>Artikel ini diimpor otomatis melalui mesin <strong>WordPress WXR Importer</strong> dengan sanitasi HTML dan perhitungan waktu baca otomatis.</p>]]></content:encoded>
    </item>
  </channel>
</rss>`;

const SAMPLE_MD_DOC = `# Katalog & Panduan Layanan Pelanggan

Dokumen ini dikonversi otomatis menggunakan **Multi-Document Importer** (.md / .html / .txt).

## Keunggulan Layanan Kami
- Proses pemesanan dan reservasi jadwal transparan
- Mendukung pembayaran QRIS Dinamis CRC-16 dan opsi DP
- Dukungan penuh pencadangan 5-Mode berverifikasi SHA-256`;

export function SiteAddonsPanel({
  lang,
  site,
  onChangeSite,
  onSaveNow,
  onAddOptionalBlock,
  onNotify,
}: SiteAddonsPanelProps) {
  const addons = normalizeSiteAddonsConfig(site.addonsConfig, site);

  const [activeSubTab, setActiveSubTab] = useState<
    'modules' | 'importer' | 'backup_theme' | 'api_playground'
  >('modules');

  // Owner reply states for reviews & support tickets
  const [replyDraftByReview, setReplyDraftByReview] = useState<Record<string, string>>({});
  const [replyDraftByTicket, setReplyDraftByTicket] = useState<Record<string, string>>({});

  // Content Importer state
  const [importMode, setImportMode] = useState<'wordpress' | 'document'>('wordpress');
  const [docTargetMode, setDocTargetMode] = useState<'blog_post' | 'richtext_block'>('blog_post');
  const [docFilename, setDocFilename] = useState('panduan-layanan.md');
  const [importRawText, setImportRawText] = useState('');
  const [importResultMsg, setImportResultMsg] = useState<string | null>(null);

  // 5-Mode Backup & Theme Skin state
  const [selectedBackupMode, setSelectedBackupMode] = useState<SiteBackupMode>('full');
  const [generatedBundleJson, setGeneratedBundleJson] = useState<string>('');
  const [generatedBundleSha256, setGeneratedBundleSha256] = useState<string>('');
  const [restoreInputJson, setRestoreInputJson] = useState<string>('');
  const [restoreFeedback, setRestoreFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [themeSkinFormat, setThemeSkinFormat] = useState<'json' | 'xml'>('json');
  const [themeSkinText, setThemeSkinText] = useState<string>('');

  // Open REST API v1 Playground state
  const [selectedEndpoint, setSelectedEndpoint] =
    useState<SiteRestApiEndpointKey>('site_profile');
  const [playgroundApiKeyInput, setPlaygroundApiKeyInput] = useState(addons.restApi.apiKey);
  const [playgroundOutput, setPlaygroundOutput] = useState<string>('');

  const updateAddons = (nextAddons: SiteAddonsConfig) => {
    onChangeSite({
      ...site,
      addonsConfig: nextAddons,
    });
  };

  const handleOwnerReplyReview = (reviewId: string) => {
    const text = (replyDraftByReview[reviewId] || '').trim();
    if (!text) return;
    const nextEntries = addons.readerReviews.entries.map((entry) => {
      if (entry.id !== reviewId) return entry;
      return {
        ...entry,
        replies: [
          ...entry.replies,
          {
            id: `rep_${entry.replies.length + 1}_${reviewId.slice(-4)}`,
            authorName: `Admin ${site.name}`,
            isOwner: true,
            comment: text,
            createdAt: new Date().toISOString(),
          },
        ],
      };
    });
    updateAddons({
      ...addons,
      readerReviews: {
        ...addons.readerReviews,
        entries: nextEntries,
      },
    });
    setReplyDraftByReview((prev) => ({ ...prev, [reviewId]: '' }));
    onNotify('Balasan ulasan pengunjung berhasil ditambahkan.');
  };

  const handleDeleteReview = (reviewId: string) => {
    updateAddons({
      ...addons,
      readerReviews: {
        ...addons.readerReviews,
        entries: addons.readerReviews.entries.filter((e) => e.id !== reviewId),
      },
    });
    onNotify('Ulasan dihapus dari situs.');
  };

  const handleAnswerTicket = (
    ticketId: string,
    nextStatus: 'answered' | 'resolved' = 'answered'
  ) => {
    const reply = (replyDraftByTicket[ticketId] || '').trim();
    const nextTickets = addons.supportTickets.tickets.map((t) => {
      if (t.ticketId !== ticketId) return t;
      return {
        ...t,
        status: nextStatus,
        ownerReply: reply || t.ownerReply || 'Terima kasih, tiket Anda telah kami tindak lanjuti.',
        updatedAt: new Date().toISOString(),
      };
    });
    updateAddons({
      ...addons,
      supportTickets: {
        ...addons.supportTickets,
        tickets: nextTickets,
      },
    });
    setReplyDraftByTicket((prev) => ({ ...prev, [ticketId]: '' }));
    onNotify(`Tiket ${ticketId} diperbarui menjadi ${nextStatus.toUpperCase()}.`);
  };

  const handleImportFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDocFilename(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImportRawText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleExecuteImport = () => {
    if (!importRawText.trim()) {
      setImportResultMsg('Masukkan atau unggah konten berkas terlebih dahulu.');
      return;
    }

    if (importMode === 'wordpress') {
      const res = parseWordPressImport({
        rawContent: importRawText,
        existingPosts: site.posts,
        authorName: site.name,
      });
      setImportResultMsg(res.summary);
      if (res.posts.length > 0) {
        const nextSite: SiteProject = {
          ...site,
          posts: [...res.posts, ...site.posts],
        };
        onChangeSite(nextSite);
        onNotify(res.summary);
      }
      return;
    }

    const docRes = parseMultiDocumentImport({
      filename: docFilename,
      rawContent: importRawText,
      targetMode: docTargetMode,
      existingPosts: site.posts,
      authorName: site.name,
    });
    setImportResultMsg(docRes.summary);
    if (docRes.post) {
      const nextSite: SiteProject = {
        ...site,
        posts: [docRes.post, ...site.posts],
      };
      onChangeSite(nextSite);
      onNotify(docRes.summary);
    } else if (docRes.block) {
      const nextSite: SiteProject = {
        ...site,
        blocks: [...site.blocks, docRes.block],
      };
      onChangeSite(nextSite);
      onNotify(docRes.summary);
    }
  };

  const handleGenerateBackupBundle = () => {
    const bundle = createSiteBackupBundle(site, selectedBackupMode);
    const pretty = JSON.stringify(bundle, null, 2);
    setGeneratedBundleJson(pretty);
    setGeneratedBundleSha256(bundle.sha256);

    const nextAddons: SiteAddonsConfig = {
      ...addons,
      lastBackupMeta: {
        lastBackupAt: bundle.createdAt,
        lastBackupMode: bundle.mode,
        lastBackupSha256: bundle.sha256,
      },
    };
    updateAddons(nextAddons);
    onNotify(
      `Bundel cadangan mode "${selectedBackupMode.toUpperCase()}" berhasil dibuat (SHA-256: ${bundle.sha256.slice(0, 12)}...).`
    );
  };

  const handleDownloadBackupFile = () => {
    if (!generatedBundleJson) return;
    if (typeof window === 'undefined') return;
    const blob = new Blob([generatedBundleJson], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${site.slug}-${selectedBackupMode}-backup.vzbk`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExecuteRestore = () => {
    const raw = restoreInputJson.trim() || generatedBundleJson.trim();
    if (!raw) {
      setRestoreFeedback({
        ok: false,
        message: 'Tempelkan isi bundel cadangan (.vzbk) terlebih dahulu.',
      });
      return;
    }
    const res = verifyAndRestoreSiteBackup(site, raw);
    if (!res.ok || !res.restoredSite) {
      setRestoreFeedback({
        ok: false,
        message: res.error || 'Gagal memulihkan cadangan situs.',
      });
      return;
    }
    onChangeSite(res.restoredSite);
    setRestoreFeedback({
      ok: true,
      message: `Cadangan mode "${(res.mode || 'full').toUpperCase()}" berhasil dipulihkan! Integritas SHA-256 terverifikasi (${res.verifiedSha256?.slice(0, 16)}...).`,
    });
    onNotify('Data situs berhasil dipulihkan dari bundel cadangan berverifikasi SHA-256.');
  };

  const handleExportTheme = (fmt: 'json' | 'xml') => {
    setThemeSkinFormat(fmt);
    const skin = exportSiteThemeSkin(site, fmt);
    setThemeSkinText(skin);
    onNotify(`Skin tema berhasil diekspor ke format ${fmt.toUpperCase()}.`);
  };

  const handleImportTheme = () => {
    const res = importSiteThemeSkin(site, themeSkinText);
    if (!res.ok || !res.theme) {
      onNotify(res.error || 'Gagal mengimpor skin tema.');
      return;
    }
    onChangeSite({
      ...site,
      theme: res.theme,
      advancedDesign: res.advancedDesign ?? site.advancedDesign,
    });
    onNotify('Skin tema berhasil diterapkan ke situs ini.');
  };

  const handleRunApiPlayground = () => {
    const res = buildSiteRestApiV1Response(
      site,
      selectedEndpoint,
      playgroundApiKeyInput
    );
    setPlaygroundOutput(
      JSON.stringify(
        {
          httpStatus: res.status,
          ok: res.ok,
          endpoint: `/api/v1/tenant/${site.hostname}?resource=${selectedEndpoint}`,
          response: res.payload,
        },
        null,
        2
      )
    );
  };

  return (
    <div
      data-testid="site-addons-panel"
      className="max-w-5xl mx-auto space-y-6"
    >
      {/* Header Banner: Emphasizing Per-Site Opt-In Philosophy */}
      <div className="p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {lang === 'id'
                ? `Modul & Add-on Opsional Situs (${site.hostname})`
                : `Per-Site Optional Modules & Add-ons (${site.hostname})`}
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed max-w-3xl">
            {lang === 'id'
              ? 'Pilih sendiri fitur tambahan yang ingin dipasang atau disembunyikan pada situs Anda (adopsi InkFrame Flipbook, LensaStudio, & WiyataxLMS). Fitur yang tidak diaktifkan tidak akan membebani tampilan situs publik Anda.'
              : 'Choose which optional modules and interactive blocks to enable on this site. Disabled modules stay completely hidden from your public visitors.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onSaveNow(site)}
          className="px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          {lang === 'id' ? 'Simpan Konfigurasi Modul Situs' : 'Save Site Modules'}
        </button>
      </div>

      {/* Native Ecosystem Add-on: VZ Converter (convert.vz.gay) — Coming Soon Banner (mirrors ads.vz.gay & pay.vz.gay) */}
      <div
        data-testid="addon-vz-converter-card"
        className="p-5 rounded-xl border border-blue-200 dark:border-blue-900/50 bg-blue-50/50 dark:bg-blue-950/20 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Wand2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Add-on VZ Converter —{' '}
              <span className="font-mono text-blue-600 dark:text-blue-400">convert.vz.gay</span>
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-amber-700 dark:text-amber-400">
              <Clock className="w-3 h-3" /> Coming Soon
            </span>
          </div>
          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed max-w-2xl">
            {lang === 'id'
              ? 'Integrasi plug-and-play layanan konverter berkas internal ekosistem vz.gay (dikelola langsung oleh sistem developer vz.gay untuk VZ Desk & situs publik tanpa perlu pengaturan Worker/API manual oleh pengguna). Pasang widget konverter langsung ke kanvas situs Anda atau daftar waitlist akses penuh konversi dokumen cloud.'
              : 'Plug-and-play file converter add-on managed internally by the vz.gay ecosystem (zero manual Worker/API setup required). Attach the widget directly to your site canvas or join the waitlist for full cloud document conversion.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(addons.vzConverterWaitlistEnabled)}
            data-testid="toggle-vz-converter-waitlist"
            onClick={() => {
              const nextEnabled = !addons.vzConverterWaitlistEnabled;
              updateAddons({
                ...addons,
                vzConverterWaitlistEnabled: nextEnabled,
              });
              onNotify(
                nextEnabled
                  ? 'Terdaftar pada waitlist integrasi penuh convert.vz.gay.'
                  : 'Status waitlist convert.vz.gay dinonaktifkan.'
              );
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              addons.vzConverterWaitlistEnabled
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white'
            }`}
          >
            {addons.vzConverterWaitlistEnabled && <CheckCircle2 className="w-3.5 h-3.5" />}
            <span>
              {addons.vzConverterWaitlistEnabled
                ? lang === 'id'
                  ? 'Terdaftar Waitlist convert.vz.gay'
                  : 'Joined convert.vz.gay Waitlist'
                : lang === 'id'
                  ? 'Ikut Waitlist convert.vz.gay'
                  : 'Join convert.vz.gay Waitlist'}
            </span>
          </button>

          <button
            type="button"
            data-testid="addon-add-block-file-converter"
            onClick={() => onAddOptionalBlock('file_converter')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-blue-300 dark:border-blue-800 bg-white dark:bg-[#13161C] hover:border-blue-500 text-xs font-semibold text-blue-700 dark:text-blue-300 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>
              {lang === 'id'
                ? 'Pasang Widget VZ Converter'
                : 'Attach VZ Converter Widget'}
            </span>
          </button>
        </div>
      </div>

      {/* Per-Site Internal Subdomain Search Add-on Card (Dual Independent Toggles) */}
      <div
        data-testid="addon-internal-search-card"
        className="p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Search className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              {lang === 'id'
                ? `Pencarian Internal Subdomain (${site.hostname})`
                : `Internal Subdomain Search (${site.hostname})`}
            </h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
            {lang === 'id'
              ? `Widget pencarian instan khusus di bawah subdomain ${site.hostname} (mengindeks halaman /$page & blok, artikel blog, serta produk toko Anda). Anda dapat mengaktifkan Ikon Cari di Header, menempel Blok Pencarian di kanvas, atau menggunakan keduanya sekaligus.`
              : `Scoped instant site search strictly indexing pages, blocks, blog posts, and store products under ${site.hostname}. Enable the Header Search icon, insert a Canvas Search Block, or use both independently.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(site.advancedDesign?.showHeaderSearch)}
            data-testid="toggle-header-internal-search"
            onClick={() => {
              const nextVal = !site.advancedDesign?.showHeaderSearch;
              onChangeSite({
                ...site,
                advancedDesign: {
                  ...DEFAULT_ADVANCED_DESIGN,
                  ...(site.advancedDesign ?? {}),
                  showHeaderSearch: nextVal,
                },
              });
              onNotify(
                nextVal
                  ? `Ikon Pencarian Internal di Header ${site.hostname} diaktifkan.`
                  : 'Ikon Pencarian Internal di Header dinonaktifkan.'
              );
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              site.advancedDesign?.showHeaderSearch
                ? 'bg-emerald-600 text-white'
                : 'border border-slate-300 dark:border-[#2A303E] text-slate-700 dark:text-slate-300 hover:border-blue-500'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            <span>
              {site.advancedDesign?.showHeaderSearch
                ? 'Ikon Cari di Header: ON'
                : 'Ikon Cari di Header: OFF'}
            </span>
          </button>

          <button
            type="button"
            data-testid="addon-add-block-site-search"
            onClick={() => onAddOptionalBlock('site_search')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>
              {lang === 'id' ? 'Pasang Blok Pencarian Situs' : 'Add Site Search Block'}
            </span>
          </button>
        </div>
      </div>

      {/* Visitor Theme Switcher Add-on Card (Light / Dark / System — 3 Placement Surfaces) */}
      <div
        data-testid="addon-theme-switcher-card"
        className="p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Palette className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              {lang === 'id'
                ? `Pengalih Tema Pengunjung: Light / Dark / System (${site.hostname})`
                : `Visitor Theme Switcher: Light / Dark / System (${site.hostname})`}
            </h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
            {lang === 'id'
              ? `Berikan kontrol mode Terang, Gelap, atau Sistem OS bagi pengunjung situs klien, merchant, & blog di ${site.hostname}. Tersedia sebagai Blok Halaman (3 gaya: Segmented, Dropdown, Siklus 1-Klik), tombol cepat di Header, maupun tombol mengambang di pojok layar.`
              : `Give visitors on ${site.hostname} seamless Light, Dark, and System OS theme switching via a Page Block (Segmented, Dropdown, or 1-Click Cycle), a Header button, or a Floating Corner widget.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label="Default Visitor Theme Mode"
            value={site.advancedDesign?.visitorThemeDefaultMode ?? 'site_default'}
            onChange={(e) => {
              const nextMode = e.target.value as ThemeSwitcherDefaultMode;
              onChangeSite({
                ...site,
                advancedDesign: {
                  ...DEFAULT_ADVANCED_DESIGN,
                  ...(site.advancedDesign ?? {}),
                  visitorThemeDefaultMode: nextMode,
                },
              });
              onNotify(
                nextMode === 'system'
                  ? `Default tema pengunjung ${site.hostname} diatur ke Sistem OS.`
                  : `Default tema pengunjung ${site.hostname} mengikuti tema pemilik (${site.theme.surfaceMode}).`
              );
            }}
            className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            <option value="site_default">
              Default: Tema Pemilik ({site.theme.surfaceMode.toUpperCase()})
            </option>
            <option value="system">Default: Ikuti Sistem OS</option>
          </select>

          <button
            type="button"
            role="switch"
            aria-checked={Boolean(site.advancedDesign?.showHeaderThemeSwitcher)}
            data-testid="toggle-header-theme-switcher"
            onClick={() => {
              const nextVal = !site.advancedDesign?.showHeaderThemeSwitcher;
              onChangeSite({
                ...site,
                advancedDesign: {
                  ...DEFAULT_ADVANCED_DESIGN,
                  ...(site.advancedDesign ?? {}),
                  showHeaderThemeSwitcher: nextVal,
                },
              });
              onNotify(
                nextVal
                  ? `Tombol Pengalih Tema di Header ${site.hostname} diaktifkan.`
                  : 'Tombol Pengalih Tema di Header dinonaktifkan.'
              );
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              site.advancedDesign?.showHeaderThemeSwitcher
                ? 'bg-emerald-600 text-white'
                : 'border border-slate-300 dark:border-[#2A303E] text-slate-700 dark:text-slate-300 hover:border-blue-500'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            <span>
              {site.advancedDesign?.showHeaderThemeSwitcher
                ? 'Tombol Header: ON'
                : 'Tombol Header: OFF'}
            </span>
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={Boolean(site.advancedDesign?.showFloatingThemeSwitcher)}
            data-testid="toggle-floating-theme-switcher"
            onClick={() => {
              const nextVal = !site.advancedDesign?.showFloatingThemeSwitcher;
              onChangeSite({
                ...site,
                advancedDesign: {
                  ...DEFAULT_ADVANCED_DESIGN,
                  ...(site.advancedDesign ?? {}),
                  showFloatingThemeSwitcher: nextVal,
                },
              });
              onNotify(
                nextVal
                  ? `Widget Pengalih Tema Mengambang di ${site.hostname} diaktifkan.`
                  : 'Widget Pengalih Tema Mengambang dinonaktifkan.'
              );
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              site.advancedDesign?.showFloatingThemeSwitcher
                ? 'bg-emerald-600 text-white'
                : 'border border-slate-300 dark:border-[#2A303E] text-slate-700 dark:text-slate-300 hover:border-blue-500'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {site.advancedDesign?.showFloatingThemeSwitcher
                ? 'Pojok Layar: ON'
                : 'Pojok Layar: OFF'}
            </span>
          </button>

          <button
            type="button"
            data-testid="addon-add-block-theme-switcher"
            onClick={() => onAddOptionalBlock('theme_switcher')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>
              {lang === 'id' ? 'Pasang Blok Pengalih Tema' : 'Add Theme Switcher Block'}
            </span>
          </button>
        </div>
      </div>

      {/* Quick Canvas Block Launcher (Optional Blocks for this Site) */}
      <div className="p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              {lang === 'id'
                ? 'Tambah Blok Interaktif Opsional ke Halaman Situs Ini'
                : 'Add Optional Interactive Blocks to This Site'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'id'
                ? 'Klik salah satu blok di bawah jika Anda ingin menyematkan fitur tersebut ke kanvas visual situs Anda.'
                : 'Click any block below to insert it into your site canvas.'}
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {site.blocks.length} Blok Aktif di Kanvas
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <button
            type="button"
            data-testid="addon-add-block-flipbook"
            onClick={() => onAddOptionalBlock('flipbook')}
            className="text-left p-3.5 rounded-xl border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11] hover:border-blue-500 transition-colors space-y-1.5 cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs font-bold text-blue-600 dark:text-blue-400">
              <span className="inline-flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5" />
                <span>+ Flipbook 3D Katalog</span>
              </span>
              <Plus className="w-3.5 h-3.5" />
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
              Majalah/katalog digital dengan 4 efek balik halaman & suara kertas Web Audio.
            </p>
          </button>

          <button
            type="button"
            data-testid="addon-add-block-quiz"
            onClick={() => onAddOptionalBlock('quiz')}
            className="text-left p-3.5 rounded-xl border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11] hover:border-blue-500 transition-colors space-y-1.5 cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs font-bold text-emerald-600 dark:text-emerald-400">
              <span className="inline-flex items-center gap-1.5">
                <HelpCircle className="w-3.5 h-3.5" />
                <span>+ Kuis Edukatif</span>
              </span>
              <Plus className="w-3.5 h-3.5" />
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
              Widget kuis pilihan ganda interaktif dengan skor instan & pembahasan jawaban.
            </p>
          </button>

          <button
            type="button"
            data-testid="addon-add-block-booking"
            onClick={() => onAddOptionalBlock('booking')}
            className="text-left p-3.5 rounded-xl border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11] hover:border-blue-500 transition-colors space-y-1.5 cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs font-bold text-amber-600 dark:text-amber-400">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" />
                <span>+ Booking & Lightbox</span>
              </span>
              <Plus className="w-3.5 h-3.5" />
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
              Jadwal reservasi layanan studio + galeri foto Portfolio Lightbox bermetadata.
            </p>
          </button>

          <button
            type="button"
            data-testid="addon-add-block-calendar-downloads"
            onClick={() => onAddOptionalBlock('calendar_downloads')}
            className="text-left p-3.5 rounded-xl border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11] hover:border-blue-500 transition-colors space-y-1.5 cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs font-bold text-indigo-600 dark:text-indigo-400">
              <span className="inline-flex items-center gap-1.5">
                <Download className="w-3.5 h-3.5" />
                <span>+ Kalender & Unduhan</span>
              </span>
              <Plus className="w-3.5 h-3.5" />
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
              Agenda kegiatan & kartu unduhan dokumen dengan tautan Multi-CDN (R2/S3/GDrive).
            </p>
          </button>

          <button
            type="button"
            data-testid="addon-add-block-member-card"
            onClick={() => onAddOptionalBlock('member_card')}
            className="text-left p-3.5 rounded-xl border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11] hover:border-blue-500 transition-colors space-y-1.5 cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs font-bold text-purple-600 dark:text-purple-400">
              <span className="inline-flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5" />
                <span>+ Kartu Member & QR Bio</span>
              </span>
              <Plus className="w-3.5 h-3.5" />
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
              Studio generator ID Card komunitas PNG (1040×640) dengan nomor seri, domisili nyata/game, & QR Link-in-Bio.
            </p>
          </button>

          <button
            type="button"
            data-testid="addon-add-block-hybrid-map"
            onClick={() => onAddOptionalBlock('hybrid_map')}
            className="text-left p-3.5 rounded-xl border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11] hover:border-blue-500 transition-colors space-y-1.5 cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs font-bold text-rose-600 dark:text-rose-400">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" />
                <span>+ Peta Pin Hybrid & Atlas</span>
              </span>
              <Plus className="w-3.5 h-3.5" />
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
              Peta pin interaktif 2-lapis: Lokasi Toko Koordinat GPS Nyata & Denah Atlas Komunitas tempat pengunjung menaruh pin.
            </p>
          </button>
        </div>
      </div>

      {/* Sub-Navigation Tabs inside Site Add-ons Panel */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 p-1.5 rounded-xl bg-slate-100 dark:bg-[#181C26]">
        {(
          [
            ['modules', Star, '1. Modul Publik (Ulasan & Tiket)'],
            ['importer', Upload, '2. Importer WP WXR & Dokumen'],
            ['backup_theme', Archive, '3. 5-Mode Backup SHA-256 & Tema'],
            ['api_playground', Code2, '4. Open REST API v1 & API Key'],
          ] as const
        ).map(([key, Icon, label]) => (
          <button
            key={key}
            type="button"
            data-testid={`addons-subtab-${key}`}
            onClick={() => setActiveSubTab(key)}
            className={`inline-flex items-center justify-center sm:justify-start gap-2 px-3 py-2.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              activeSubTab === key
                ? 'bg-white dark:bg-[#232938] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{label}</span>
          </button>
        ))}
      </div>

      {/* SUB-TAB 1: OPT-IN PUBLIC WIDGET MODULES (REVIEWS, TICKETS, MULTI-CDN) */}
      {activeSubTab === 'modules' && (
        <div className="space-y-6">
          {/* Module A: Nested Reader Reviews & Star Ratings (1-5 Stars) */}
          <div className="p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Star className="w-4 h-4 text-amber-500 shrink-0" />
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    Modul Ulasan Bintang (1–5) &amp; Komentar Pembaca Bersarang
                  </h3>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Jika diaktifkan, pengunjung situs publik dapat memberikan rating bintang dan diskusi komentar bersarang di bagian bawah situs/artikel Anda.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={addons.readerReviews.enabled}
                data-testid="toggle-reader-reviews-module"
                onClick={() =>
                  updateAddons({
                    ...addons,
                    readerReviews: {
                      ...addons.readerReviews,
                      enabled: !addons.readerReviews.enabled,
                    },
                  })
                }
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  addons.readerReviews.enabled
                    ? 'bg-emerald-600 text-white'
                    : 'border border-slate-300 dark:border-[#2A303E] text-slate-700 dark:text-slate-300'
                }`}
              >
                {addons.readerReviews.enabled
                  ? 'Aktif di Situs Publik (ON)'
                  : 'Nonaktif / Tersembunyi (OFF)'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-[#232732]">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Judul Bagian Ulasan di Situs
                </label>
                <input
                  type="text"
                  value={addons.readerReviews.heading}
                  onChange={(e) =>
                    updateAddons({
                      ...addons,
                      readerReviews: {
                        ...addons.readerReviews,
                        heading: e.target.value,
                      },
                    })
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex items-end pb-1">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={addons.readerReviews.allowReplies}
                    onChange={(e) =>
                      updateAddons({
                        ...addons,
                        readerReviews: {
                          ...addons.readerReviews,
                          allowReplies: e.target.checked,
                        },
                      })
                    }
                  />
                  <span>Izinkan Balasan Komentar Bersarang (Nested Replies)</span>
                </label>
              </div>
            </div>

            {/* Existing Reviews Moderation & Owner Reply */}
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Daftar Ulasan Masuk ({addons.readerReviews.entries.length})
              </div>
              {addons.readerReviews.entries.map((rev) => (
                <div
                  key={rev.id}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {rev.authorName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-amber-600 dark:text-amber-400 font-bold tabular-nums">
                        {'★'.repeat(rev.rating)}{'☆'.repeat(Math.max(0, 5 - rev.rating))} ({rev.rating}/5)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteReview(rev.id)}
                      className="text-[11px] text-red-500 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Hapus</span>
                    </button>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300">
                    {rev.comment}
                  </p>
                  {rev.replies.length > 0 && (
                    <div className="pl-3 border-l border-slate-300 dark:border-slate-700 space-y-1.5 pt-1">
                      {rev.replies.map((rep) => (
                        <div key={rep.id} className="text-[11px]">
                          <span className="font-bold text-blue-600 dark:text-blue-400">
                            {rep.authorName}:
                          </span>{' '}
                          <span className="text-slate-600 dark:text-slate-300">
                            {rep.comment}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={replyDraftByReview[rev.id] || ''}
                      onChange={(e) =>
                        setReplyDraftByReview((prev) => ({
                          ...prev,
                          [rev.id]: e.target.value,
                        }))
                      }
                      placeholder="Tulis balasan resmi pemilik situs..."
                      className="flex-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleOwnerReplyReview(rev.id)}
                      className="px-3 py-1 rounded-lg bg-slate-900 dark:bg-[#232938] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Balas
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Module B: Customer Support Ticket Widget (TKT-...) */}
          <div className="p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <LifeBuoy className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    Modul Sistem Tiket Bantuan Pelanggan (<span className="font-mono">TKT-...</span>)
                  </h3>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Jika diaktifkan, pengunjung situs atau pembeli dapat mengirim tiket bantuan berlacak (<span className="font-mono">TKT-YYYYMMDD-...</span>) dan melihat balasan Anda.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={addons.supportTickets.enabled}
                data-testid="toggle-support-tickets-module"
                onClick={() =>
                  updateAddons({
                    ...addons,
                    supportTickets: {
                      ...addons.supportTickets,
                      enabled: !addons.supportTickets.enabled,
                    },
                  })
                }
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  addons.supportTickets.enabled
                    ? 'bg-emerald-600 text-white'
                    : 'border border-slate-300 dark:border-[#2A303E] text-slate-700 dark:text-slate-300'
                }`}
              >
                {addons.supportTickets.enabled
                  ? 'Aktif di Situs Publik (ON)'
                  : 'Nonaktif / Tersembunyi (OFF)'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-[#232732]">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Departemen / Meja Bantuan
                </label>
                <input
                  type="text"
                  value={addons.supportTickets.departmentLabel}
                  onChange={(e) =>
                    updateAddons({
                      ...addons,
                      supportTickets: {
                        ...addons.supportTickets,
                        departmentLabel: e.target.value,
                      },
                    })
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Catatan Estimasi Respons (SLA)
                </label>
                <input
                  type="text"
                  value={addons.supportTickets.slaNote}
                  onChange={(e) =>
                    updateAddons({
                      ...addons,
                      supportTickets: {
                        ...addons.supportTickets,
                        slaNote: e.target.value,
                      },
                    })
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs"
                />
              </div>
            </div>

            {/* Ticket Queue */}
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Antrean Tiket Pelanggan ({addons.supportTickets.tickets.length})
              </div>
              {addons.supportTickets.tickets.map((tkt) => (
                <div
                  key={tkt.ticketId}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11] space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                        {tkt.ticketId}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {tkt.subject}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] font-semibold uppercase text-emerald-700 dark:text-emerald-400">
                      STATUS: {tkt.status.toUpperCase()}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Pengirim: <strong>{tkt.visitorName}</strong> ({tkt.visitorContact || 'Tanpa kontak'}) · Kategori: {tkt.category}
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300">
                    {tkt.message}
                  </p>
                  {tkt.ownerReply && (
                    <div className="p-2.5 rounded-lg bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-900/50 text-xs">
                      <span className="font-semibold text-blue-700 dark:text-blue-300">
                        Balasan Resmi Toko/Situs:
                      </span>{' '}
                      <span>{tkt.ownerReply}</span>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={replyDraftByTicket[tkt.ticketId] || ''}
                      onChange={(e) =>
                        setReplyDraftByTicket((prev) => ({
                          ...prev,
                          [tkt.ticketId]: e.target.value,
                        }))
                      }
                      placeholder="Ketik tanggapan atau solusi tiket..."
                      className="flex-1 min-w-[200px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleAnswerTicket(tkt.ticketId, 'answered')}
                      className="px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Kirim Balasan
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAnswerTicket(tkt.ticketId, 'resolved')}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-[#2A303E] text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Tandai Selesai
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Module C: Multi-CDN Asset Preferences (Keep D1/R2/KV Core + Optional Multi-CDN) */}
          <div className="p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Cloud className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Konfigurasi Multi-CDN Opsional (Pendamping Cloudflare R2 Utama)
                </h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Penyimpanan utama tetap menggunakan Cloudflare D1, R2, dan KV. Anda dapat mengatur tautan mirror Multi-CDN opsional untuk blok Kalender &amp; Unduhan atau katalog berkas besar.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Provider CDN Utama Situs
                </label>
                <select
                  value={addons.multiCdn.preferredProvider}
                  onChange={(e) =>
                    updateAddons({
                      ...addons,
                      multiCdn: {
                        ...addons.multiCdn,
                        preferredProvider: e.target.value as MultiCdnProviderId,
                      },
                    })
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs"
                >
                  <option value="cloudflare_r2">Cloudflare R2 (Utama)</option>
                  <option value="s3_compatible">S3-Compatible Object Storage</option>
                  <option value="gdrive_cdn">Google Drive Public CDN Link</option>
                  <option value="cloudinary">Cloudinary Media CDN</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Domain Publik Cloudflare R2
                </label>
                <input
                  type="text"
                  value={addons.multiCdn.r2PublicDomain}
                  onChange={(e) =>
                    updateAddons({
                      ...addons,
                      multiCdn: {
                        ...addons.multiCdn,
                        r2PublicDomain: e.target.value,
                      },
                    })
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Endpoint S3 / Bucket URL (Opsional)
                </label>
                <input
                  type="text"
                  value={addons.multiCdn.s3EndpointUrl}
                  onChange={(e) =>
                    updateAddons({
                      ...addons,
                      multiCdn: {
                        ...addons.multiCdn,
                        s3EndpointUrl: e.target.value,
                      },
                    })
                  }
                  placeholder="https://s3.ap-southeast-1.amazonaws.com/..."
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Cloudinary Cloud Name / GDrive ID
                </label>
                <input
                  type="text"
                  value={addons.multiCdn.cloudinaryCloudName}
                  onChange={(e) =>
                    updateAddons({
                      ...addons,
                      multiCdn: {
                        ...addons.multiCdn,
                        cloudinaryCloudName: e.target.value,
                      },
                    })
                  }
                  placeholder="demo-cloud-cdn"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs"
                />
              </div>
            </div>
          </div>

          {/* Module D: Republik Jomokerto Image-Only Community Timeline (CDN-Safe MIME Guard) */}
          <div className="p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    Modul Dinding Timeline Komunitas Gambar-Saja (CDN-Safe MIME Guard)
                  </h3>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Diadopsi dari Republik Jomokerto: pengunjung situs dapat membagikan unggahan foto &amp; kabar komunitas. Hanya mengizinkan MIME gambar ramah CDN (JPEG, PNG, WebP, GIF, AVIF, SVG ≤ 10 MB) dan menolak video/audio.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(addons.communityTimeline?.enabled)}
                data-testid="toggle-community-timeline-module"
                onClick={() =>
                  updateAddons({
                    ...addons,
                    communityTimeline: {
                      ...(addons.communityTimeline ?? {
                        enabled: false,
                        heading: `Dinding Komunitas & Galeri ${site.name}`,
                        allowVisitorPosts: true,
                        posts: [],
                      }),
                      enabled: !addons.communityTimeline?.enabled,
                    },
                  })
                }
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  addons.communityTimeline?.enabled
                    ? 'bg-emerald-600 text-white'
                    : 'border border-slate-300 dark:border-[#2A303E] text-slate-700 dark:text-slate-300'
                }`}
              >
                {addons.communityTimeline?.enabled
                  ? 'Aktif di Situs Publik (ON)'
                  : 'Nonaktif / Tersembunyi (OFF)'}
              </button>
            </div>
          </div>

          {/* Module E: Republik Jomokerto Multi-Channel Community Chat (#channel) */}
          <div className="p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Hash className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    Modul Ruang Obrolan Multi-Kanal Komunitas (#channel)
                  </h3>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Sediakan ruang diskusi multi-kanal (mis. <span className="font-mono">#alun-alun-umum</span>, <span className="font-mono">#tanya-layanan</span>, <span className="font-mono">#mabar-komunitas</span>) di bagian bawah situs publik Anda.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(addons.communityChat?.enabled)}
                data-testid="toggle-community-chat-module"
                onClick={() =>
                  updateAddons({
                    ...addons,
                    communityChat: {
                      ...(addons.communityChat ?? {
                        enabled: false,
                        heading: `Ruang Obrolan Komunitas ${site.name}`,
                        channels: ['alun-alun-umum', 'tanya-layanan', 'mabar-komunitas'],
                        messages: [],
                      }),
                      enabled: !addons.communityChat?.enabled,
                    },
                  })
                }
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  addons.communityChat?.enabled
                    ? 'bg-emerald-600 text-white'
                    : 'border border-slate-300 dark:border-[#2A303E] text-slate-700 dark:text-slate-300'
                }`}
              >
                {addons.communityChat?.enabled
                  ? 'Aktif di Situs Publik (ON)'
                  : 'Nonaktif / Tersembunyi (OFF)'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: CONTENT IMPORTER (WORDPRESS WXR XML/JSON & MD/HTML/TXT) */}
      {activeSubTab === 'importer' && (
        <div className="p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Importer Artikel WordPress XML (WXR) / JSON &amp; Dokumen (.md, .html, .txt)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Impor artikel dari blog WordPress lama atau berkas dokumen langsung ke situs {site.hostname} dengan sanitasi keamanan otomatis.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setImportMode('wordpress');
                  setImportRawText(SAMPLE_WXR_XML);
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#2A303E] text-xs font-semibold hover:border-blue-500 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Muat Contoh WordPress WXR
              </button>
              <button
                type="button"
                onClick={() => {
                  setImportMode('document');
                  setDocFilename('katalog-layanan.md');
                  setImportRawText(SAMPLE_MD_DOC);
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#2A303E] text-xs font-semibold hover:border-blue-500 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Muat Contoh Dokumen .MD
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Jenis Sumber Impor
              </label>
              <select
                value={importMode}
                onChange={(e) => setImportMode(e.target.value as 'wordpress' | 'document')}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs"
              >
                <option value="wordpress">WordPress XML (WXR) atau JSON Post Array</option>
                <option value="document">Dokumen Markdown (.md), HTML (.html), atau Teks (.txt)</option>
              </select>
            </div>

            {importMode === 'document' && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Target Konversi Dokumen
                </label>
                <select
                  value={docTargetMode}
                  onChange={(e) =>
                    setDocTargetMode(e.target.value as 'blog_post' | 'richtext_block')
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs"
                >
                  <option value="blog_post">Simpan sebagai Artikel Blog Situs</option>
                  <option value="richtext_block">Tambahkan sebagai Blok Halaman Rich Text</option>
                </select>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Unggah Berkas dari Perangkat
              </label>
              <label className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-dashed border-slate-300 dark:border-[#2A303E] hover:border-blue-500 text-xs font-semibold cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-blue-600" />
                <span className="truncate">Pilih File (.xml, .json, .md, .html, .txt)</span>
                <input
                  type="file"
                  accept=".xml,.json,.md,.markdown,.html,.htm,.txt"
                  onChange={handleImportFileSelect}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Konten Mentah Berkas (XML WXR / JSON / Markdown / HTML / TXT)
            </label>
            <textarea
              rows={8}
              value={importRawText}
              onChange={(e) => setImportRawText(e.target.value)}
              placeholder="Tempelkan isi XML WordPress (<item>...</item>), JSON array artikel, atau teks Markdown/HTML di sini..."
              className="w-full p-3 rounded-xl border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              data-testid="execute-content-import-btn"
              onClick={handleExecuteImport}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Jalankan Impor ke Situs Ini</span>
            </button>

            {importResultMsg && (
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                {importResultMsg}
              </span>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: 5-MODE SHA-256 BACKUP & RESTORE + THEME SKIN EXPORT/IMPORT */}
      {activeSubTab === 'backup_theme' && (
        <div className="space-y-6">
          <div className="p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  5-Mode Backup &amp; Restore Situs Berverifikasi Hash SHA-256
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Pilih cakupan pencadangan situs {site.hostname}. Setiap arsip dilengkapi tanda tangan integritas SHA-256 untuk mencegah kerusakan data saat pemulihan.
                </p>
              </div>
              {addons.lastBackupMeta && (
                <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 tabular-nums">
                  Terakhir: {addons.lastBackupMeta.lastBackupMode.toUpperCase()} · SHA256:{' '}
                  {addons.lastBackupMeta.lastBackupSha256.slice(0, 10)}...
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              {BACKUP_MODE_META.map((bm) => {
                const selected = selectedBackupMode === bm.mode;
                return (
                  <button
                    key={bm.mode}
                    type="button"
                    data-testid={`backup-mode-btn-${bm.mode}`}
                    onClick={() => setSelectedBackupMode(bm.mode)}
                    className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                      selected
                        ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/25'
                        : 'border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11]'
                    }`}
                  >
                    <div className="font-display text-xs font-bold text-slate-900 dark:text-white">
                      {bm.labelId}
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                      {bm.descId}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                data-testid="generate-site-backup-btn"
                onClick={handleGenerateBackupBundle}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Buat Bundel Cadangan ({selectedBackupMode.toUpperCase()})</span>
              </button>

              {generatedBundleJson && (
                <button
                  type="button"
                  onClick={handleDownloadBackupFile}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-[#2A303E] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh Arsip ({site.slug}.vzbk)</span>
                </button>
              )}
            </div>

            {generatedBundleSha256 && (
              <div className="p-3.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                    Checksum Integritas Bundel (SHA-256):
                  </span>
                  <code
                    data-testid="backup-sha256-hash"
                    className="font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-300 tabular-nums break-all"
                  >
                    {generatedBundleSha256}
                  </code>
                </div>
                <textarea
                  rows={5}
                  readOnly
                  value={generatedBundleJson}
                  className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#0B0D11] font-mono text-[11px]"
                />
              </div>
            )}

            {/* Restore Section */}
            <div className="pt-3 border-t border-slate-200 dark:border-[#232732] space-y-2.5">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                Pulihkan (Restore) Situs dari Bundel Cadangan Berverifikasi SHA-256
              </label>
              <textarea
                rows={4}
                value={restoreInputJson}
                onChange={(e) => setRestoreInputJson(e.target.value)}
                placeholder="Tempelkan isi arsip .vzbk di sini (atau kosongkan untuk memulihkan dari bundel yang baru dibuat di atas)..."
                className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs"
              />
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  data-testid="restore-site-backup-btn"
                  onClick={handleExecuteRestore}
                  className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-[#232938] hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Verifikasi SHA-256 &amp; Pulihkan Situs</span>
                </button>
                {restoreFeedback && (
                  <span
                    className={`text-xs font-semibold ${
                      restoreFeedback.ok
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {restoreFeedback.message}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Theme Skin Export / Import (JSON & XML) */}
          <div className="p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Palette className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Ekspor &amp; Impor Skin Tema Situs (Format JSON / XML)
                </h3>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleExportTheme('json')}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                    themeSkinFormat === 'json'
                      ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                      : 'border-slate-200 dark:border-[#2A303E]'
                  }`}
                >
                  Ekspor JSON Skin
                </button>
                <button
                  type="button"
                  onClick={() => handleExportTheme('xml')}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                    themeSkinFormat === 'xml'
                      ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                      : 'border-slate-200 dark:border-[#2A303E]'
                  }`}
                >
                  Ekspor XML Skin
                </button>
              </div>
            </div>

            <textarea
              rows={5}
              value={themeSkinText}
              onChange={(e) => setThemeSkinText(e.target.value)}
              placeholder="Klik 'Ekspor JSON Skin' atau 'Ekspor XML Skin' di atas, atau tempelkan kode skin tema untuk diterapkan ke situs ini..."
              className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs"
            />

            <button
              type="button"
              onClick={handleImportTheme}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileCode2 className="w-3.5 h-3.5" />
              <span>Terapkan Skin Tema ke Situs Ini</span>
            </button>
          </div>
        </div>
      )}

      {/* SUB-TAB 4: PER-SITE OPEN REST API v1 PLAYGROUND & X-API-KEY MANAGER */}
      {activeSubTab === 'api_playground' && (
        <div className="p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Open REST API v1 Situs &amp; Manajer <span className="font-mono">X-API-Key</span>
                </h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Aktifkan akses endpoint JSON terstruktur untuk situs {site.hostname} agar dapat diintegrasikan dengan aplikasi mobile atau layanan pihak ketiga.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={addons.restApi.enabled}
              data-testid="toggle-rest-api-module"
              onClick={() =>
                updateAddons({
                  ...addons,
                  restApi: {
                    ...addons.restApi,
                    enabled: !addons.restApi.enabled,
                  },
                })
              }
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                addons.restApi.enabled
                  ? 'bg-emerald-600 text-white'
                  : 'border border-slate-300 dark:border-[#2A303E] text-slate-700 dark:text-slate-300'
              }`}
            >
              {addons.restApi.enabled
                ? 'REST API Situs Aktif (ON)'
                : 'REST API Nonaktif (OFF)'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2 border-t border-slate-200 dark:border-[#232732]">
            <div className="sm:col-span-7">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Kunci Akses Situs (<span className="font-mono">X-API-Key</span>)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={addons.restApi.apiKey}
                  className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(addons.restApi.apiKey);
                    onNotify('X-API-Key situs berhasil disalin.');
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#2A303E] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Salin</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nextKey = `${generateSiteRestApiKey(site.id, site.hostname)}_${Math.floor(10 + Math.random() * 89)}`;
                    updateAddons({
                      ...addons,
                      restApi: {
                        ...addons.restApi,
                        apiKey: nextKey,
                      },
                    });
                    setPlaygroundApiKeyInput(nextKey);
                    onNotify('X-API-Key situs diperbarui.');
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#2A303E] text-xs font-semibold cursor-pointer"
                >
                  Rotasi Key
                </button>
              </div>
            </div>

            <div className="sm:col-span-5 flex items-end pb-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={addons.restApi.allowPublicRead}
                  onChange={(e) =>
                    updateAddons({
                      ...addons,
                      restApi: {
                        ...addons.restApi,
                        allowPublicRead: e.target.checked,
                      },
                    })
                  }
                />
                <span>Izinkan GET Publik Tanpa Key (Read-Only)</span>
              </label>
            </div>
          </div>

          {/* Interactive Playground */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                Interactive Open REST API v1 Playground
              </span>
              <span className="font-mono text-[11px] text-blue-600 dark:text-blue-400">
                GET /api/v1/tenant/{site.hostname}?resource={selectedEndpoint}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-5">
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Pilih Resource Endpoint
                </label>
                <select
                  value={selectedEndpoint}
                  onChange={(e) =>
                    setSelectedEndpoint(e.target.value as SiteRestApiEndpointKey)
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] font-mono text-xs"
                >
                  <option value="site_profile">site_profile (Profil &amp; Statistik Situs)</option>
                  <option value="posts">posts (Daftar Artikel Terbit)</option>
                  <option value="products">products (Katalog Produk Aktif)</option>
                  <option value="reviews">reviews (Ulasan Bintang Pengunjung)</option>
                  <option value="tickets">tickets (Status Tiket Bantuan TKT-...)</option>
                </select>
              </div>
              <div className="sm:col-span-5">
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Header X-API-Key Uji Coba
                </label>
                <input
                  type="text"
                  value={playgroundApiKeyInput}
                  onChange={(e) => setPlaygroundApiKeyInput(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] font-mono text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="button"
                  data-testid="run-rest-api-playground-btn"
                  onClick={handleRunApiPlayground}
                  className="w-full py-1.5 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Uji GET</span>
                </button>
              </div>
            </div>

            {playgroundOutput && (
              <pre
                data-testid="rest-api-playground-output"
                className="p-3 rounded-lg bg-slate-900 text-emerald-300 font-mono text-[11px] overflow-x-auto max-h-64"
              >
                {playgroundOutput}
              </pre>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
