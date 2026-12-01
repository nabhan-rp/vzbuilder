'use client';

import { useEffect, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Code2,
  Eye,
  Layers,
  LayoutGrid,
  LayoutTemplate,
  Loader2,
  Lock,
  Palette,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Unlink,
  Users,
  X,
} from 'lucide-react';
import { applyCommunityTemplateToSite } from '@/lib/collabEngine';
import {
  BLOG_LAYOUT_META,
  BLOG_LAYOUT_STYLES,
  BUILDER_LAYOUT_META,
  BUILDER_LAYOUT_STYLES,
  BUSINESS_LAYOUT_META,
  BUSINESS_LAYOUT_STYLES,
  getLayoutStyleLabel,
  STYLE_FAMILY_OPTIONS,
} from '@/lib/creativeTemplates';
import {
  applyTemplateToSite,
  DEFAULT_ADVANCED_DESIGN,
  DEFAULT_BLOG_SETTINGS,
  DEFAULT_BUILDER_SETTINGS,
  DEFAULT_BUSINESS_SETTINGS,
  detachTemplateToScratch,
  filterTemplatesCatalog,
  findTemplateForService,
  getTemplateCategoriesForService,
  getTemplateCategoryCounts,
  getTemplatesForService,
  getThemePresetsForService,
  paginateTemplatesCatalog,
  resolveBlogSettings,
  resolveBuilderSettings,
  resolveBusinessSettings,
  resolveSiteCreationMode,
  TEMPLATE_PAGE_SIZE_OPTIONS,
  type SiteTemplateDefinition,
} from '@/lib/templates';
import {
  summarizeTemplateDefaults,
  TemplatePreviewModal,
  TemplateWireframePreview,
} from './TemplatePreviewModal';
import { VzDeskDesignStudioSection } from './VzDeskDesignStudioSection';
import type {
  AdvancedDesignConfig,
  BlogLayoutStyle,
  BlogTemplateSettings,
  BuilderLayoutStyle,
  BuilderTemplateSettings,
  BusinessLayoutStyle,
  BusinessTemplateSettings,
  CommunityTemplateRecord,
  Language,
  ServiceType,
  SiteMediaAsset,
  SiteProject,
  TemplateStyleFamily,
} from '@/lib/types';

interface TemplatesThemesPanelProps {
  lang: Language;
  site: SiteProject;
  actorEmail?: string;
  getAuthHeaders?: () => Promise<Record<string, string>>;
  onApplySiteUpdate: (
    updated: SiteProject,
    toastMsg: string,
    targetTab?: 'canvas' | 'code' | 'templates'
  ) => void;
  onMediaUploaded?: (asset: SiteMediaAsset) => void;
}

const SERVICE_META: Record<
  ServiceType,
  {
    name: string;
    domainHint: string;
    settingsTitleId: string;
    settingsTitleEn: string;
    settingsDescId: string;
    settingsDescEn: string;
  }
> = {
  builder: {
    name: 'VZ Web Builder',
    domainHint: 'builder.vz.gay',
    settingsTitleId: 'Setelan Template Khusus VZ Web Builder',
    settingsTitleEn: 'VZ Web Builder Template Settings',
    settingsDescId:
      'Hanya berlaku untuk situs Web Builder ini (lebar kontainer, susunan hero, gaya CTA, nomor seksi). Tidak tersinkron ke Marketplace atau Go-Blog.',
    settingsDescEn:
      'Applies only to this Web Builder site (container width, hero layout, CTA style, section numbering). Never synced to Marketplace or Go-Blog.',
  },
  business: {
    name: 'VZ Business Marketplace',
    domainHint: 'business.vz.gay',
    settingsTitleId: 'Setelan Template Khusus VZ Business Marketplace',
    settingsTitleEn: 'VZ Business Marketplace Template Settings',
    settingsDescId:
      'Hanya berlaku untuk etalase Marketplace ini (kolom katalog, stok, SKU, label tombol checkout, banner promo). Terpisah penuh dari layanan lain.',
    settingsDescEn:
      'Applies only to this Marketplace storefront (catalog columns, stock, SKU, checkout CTA label, promo banner). Fully isolated from other services.',
  },
  blog: {
    name: 'Go-Blog',
    domainHint: 'go-blog.vz.gay',
    settingsTitleId: 'Setelan Template Khusus Go-Blog',
    settingsTitleEn: 'Go-Blog Template Settings',
    settingsDescId:
      'Hanya berlaku untuk publikasi Go-Blog ini (layout feed artikel, waktu baca, baris penulis, tag, dan tombol RSS). Terpisah penuh dari layanan lain.',
    settingsDescEn:
      'Applies only to this Go-Blog publication (article feed layout, reading time, author meta, tags, RSS button). Fully isolated from other services.',
  },
};

export function TemplatesThemesPanel({
  lang,
  site,
  actorEmail,
  getAuthHeaders,
  onApplySiteUpdate,
  onMediaUploaded,
}: TemplatesThemesPanelProps) {
  const [selectedStyleFamily, setSelectedStyleFamily] = useState<'all' | TemplateStyleFamily>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(5);
  const [showAllTemplates, setShowAllTemplates] = useState<boolean>(false);
  const [previewTemplate, setPreviewTemplate] = useState<SiteTemplateDefinition | null>(null);
  const [pendingTemplate, setPendingTemplate] = useState<SiteTemplateDefinition | null>(null);
  const [showDetachDialog, setShowDetachDialog] = useState(false);
  const [communityTemplates, setCommunityTemplates] = useState<CommunityTemplateRecord[]>([]);
  const [showSubmitForm, setShowSubmitForm] = useState(false);
  const [submitName, setSubmitName] = useState('');
  const [submitCategory, setSubmitCategory] = useState('Komunitas');
  const [submitDesc, setSubmitDesc] = useState('');
  const [submitEmail, setSubmitEmail] = useState('');
  const [submitAuthorName, setSubmitAuthorName] = useState('');
  const [submittingTpl, setSubmittingTpl] = useState(false);
  const [submitFeedback, setSubmitFeedback] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!pendingTemplate && !showDetachDialog) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPendingTemplate(null);
        setShowDetachDialog(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingTemplate, showDetachDialog]);

  useEffect(() => {
    let active = true;
    fetch(`/api/templates/community?service=${encodeURIComponent(site.service)}`)
      .then((res) => res.json())
      .then((data: { templates?: CommunityTemplateRecord[] }) => {
        if (active && Array.isArray(data.templates)) {
          setCommunityTemplates(
            data.templates.filter(
              (t) => t.service === site.service && t.status === 'approved'
            )
          );
        }
      })
      .catch(() => {
        // ignore network error
      });
    return () => {
      active = false;
    };
  }, [site.service]);

  const handleSubmitCommunityTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingTpl(true);
    setSubmitError(null);
    setSubmitFeedback(null);
    try {
      const authHeaders = getAuthHeaders ? await getAuthHeaders() : {};
      const res = await fetch('/api/templates/community', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          siteId: site.id,
          name: submitName.trim(),
          category: submitCategory.trim() || 'Komunitas',
          description: submitDesc.trim(),
          submittedByEmail: submitEmail.trim(),
          submittedByName: submitAuthorName.trim(),
        }),
      });
      const data = (await res.json()) as {
        template?: CommunityTemplateRecord;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.template) {
        setSubmitError(data.error ?? 'Gagal mengajukan template ke antrean moderasi.');
        return;
      }
      setSubmitFeedback(
        data.message ??
          'Template berhasil diajukan dan menunggu persetujuan Admin/Owner di /moderation.'
      );
      setSubmitName('');
      setSubmitDesc('');
      setShowSubmitForm(false);
    } finally {
      setSubmittingTpl(false);
    }
  };

  const meta = SERVICE_META[site.service];
  const serviceTemplates = getTemplatesForService(site.service);
  const categories = getTemplateCategoriesForService(site.service);
  const categoryCounts = getTemplateCategoryCounts(serviceTemplates);
  const serviceThemePresets = getThemePresetsForService(site.service);

  const effectiveCategory =
    selectedCategory === 'all' || categories.includes(selectedCategory)
      ? selectedCategory
      : 'all';

  const visibleTemplates = filterTemplatesCatalog(serviceTemplates, {
    query: searchQuery,
    category: effectiveCategory,
    styleFamily: selectedStyleFamily,
  });

  const pagination = paginateTemplatesCatalog(visibleTemplates, {
    page,
    pageSize,
    showAll: showAllTemplates,
  });

  const activeTemplate = findTemplateForService(site.service, site.templateId);

  const builderSettings = resolveBuilderSettings(site);
  const businessSettings = resolveBusinessSettings(site);
  const blogSettings = resolveBlogSettings(site);
  const advDesign: AdvancedDesignConfig = {
    ...DEFAULT_ADVANCED_DESIGN,
    ...(site.advancedDesign ?? {}),
  };

  const updateAdvancedDesign = (
    patch: Partial<AdvancedDesignConfig>,
    toastMsg: string
  ) => {
    onApplySiteUpdate(
      {
        ...site,
        advancedDesign: { ...advDesign, ...patch },
      },
      toastMsg
    );
  };

  const updateBuilderSettings = (
    patch: Partial<BuilderTemplateSettings>,
    toastMsg: string
  ) => {
    onApplySiteUpdate(
      {
        ...site,
        builderSettings: { ...builderSettings, ...patch },
        businessSettings: undefined,
        blogSettings: undefined,
      },
      toastMsg
    );
  };

  const updateBusinessSettings = (
    patch: Partial<BusinessTemplateSettings>,
    toastMsg: string
  ) => {
    onApplySiteUpdate(
      {
        ...site,
        businessSettings: { ...businessSettings, ...patch },
        builderSettings: undefined,
        blogSettings: undefined,
      },
      toastMsg
    );
  };

  const updateBlogSettings = (
    patch: Partial<BlogTemplateSettings>,
    toastMsg: string
  ) => {
    onApplySiteUpdate(
      {
        ...site,
        blogSettings: { ...blogSettings, ...patch },
        builderSettings: undefined,
        businessSettings: undefined,
      },
      toastMsg
    );
  };

  const handleResetServiceSettings = () => {
    if (site.service === 'builder') {
      const defaults =
        activeTemplate && activeTemplate.service === 'builder'
          ? activeTemplate.defaultSettings
          : DEFAULT_BUILDER_SETTINGS;
      updateBuilderSettings(
        defaults,
        lang === 'id'
          ? 'Setelan Web Builder dikembalikan ke bawaan template.'
          : 'Web Builder settings reset to template defaults.'
      );
      return;
    }

    if (site.service === 'business') {
      const defaults =
        activeTemplate && activeTemplate.service === 'business'
          ? activeTemplate.defaultSettings
          : DEFAULT_BUSINESS_SETTINGS;
      updateBusinessSettings(
        defaults,
        lang === 'id'
          ? 'Setelan Marketplace dikembalikan ke bawaan template.'
          : 'Marketplace settings reset to template defaults.'
      );
      return;
    }

    const defaults =
      activeTemplate && activeTemplate.service === 'blog'
        ? activeTemplate.defaultSettings
        : DEFAULT_BLOG_SETTINGS;
    updateBlogSettings(
      defaults,
      lang === 'id'
        ? 'Setelan Go-Blog dikembalikan ke bawaan template.'
        : 'Go-Blog settings reset to template defaults.'
    );
  };

  const creationMode = resolveSiteCreationMode(site);
  const isScratchSite =
    creationMode === 'scratch_blocks' || creationMode === 'scratch_code';

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      {/* DIY / Detach Template Status Bar */}
      <section className="p-4 rounded-xl border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-slate-900 dark:text-white">
              {isScratchSite
                ? creationMode === 'scratch_code'
                  ? lang === 'id'
                    ? 'Mode Aktif: Pure HTML/CSS/JS DIY (Tanpa Template)'
                    : 'Active Mode: Pure HTML/CSS/JS DIY (No Template)'
                  : lang === 'id'
                    ? 'Mode Aktif: Kanvas 0 Blok DIY (Tanpa Template)'
                    : 'Active Mode: 0-Block DIY Canvas (No Template)'
                : lang === 'id'
                  ? `Template Aktif: ${activeTemplate?.name ?? 'Bawaan Layanan'}`
                  : `Active Template: ${activeTemplate?.name ?? 'Service Default'}`}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{site.blocks.length} blok</span>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
            {lang === 'id'
              ? 'Ingin membangun situs 100% dari nol tanpa terikat gaya bawaan template? Lepas template ke mode DIY kapan saja—artikel dan produk Anda tetap aman.'
              : 'Want to build 100% from scratch without template defaults? Detach to DIY mode anytime—your posts and products remain safe.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowDetachDialog(true)}
          className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-[#2A303E] hover:border-blue-600 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
        >
          <Unlink className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          <span>
            {isScratchSite
              ? lang === 'id'
                ? 'Ubah / Reset Mode DIY'
                : 'Switch / Reset DIY Mode'
              : lang === 'id'
                ? 'Lepas Template ke Mode DIY'
                : 'Detach Template to DIY'}
          </span>
        </button>
      </section>

      {/* Detach Template -> DIY Confirmation Modal */}
      {showDetachDialog && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={
            lang === 'id' ? 'Lepas Template ke Mode DIY' : 'Detach Template to DIY Mode'
          }
        >
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] p-5 space-y-4 shadow-lg">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[11px] text-blue-600 dark:text-blue-400">
                  {meta.name} · Mode Mulai dari 0 (DIY)
                </p>
                <h4 className="mt-0.5 font-display text-base font-bold text-slate-900 dark:text-white">
                  {lang === 'id'
                    ? 'Lepas Template & Mulai Bersih?'
                    : 'Detach Template & Start Clean?'}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setShowDetachDialog(false)}
                aria-label="Tutup dialog lepas template"
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-[#1E2330] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {lang === 'id'
                ? 'Pilih bentuk kanvas kosong yang Anda inginkan. Daftar artikel, produk, domain kustom, dan metadata SEO tetap disimpan aman.'
                : 'Choose the clean DIY canvas you prefer. Your articles, products, custom domains, and SEO metadata remain safely preserved.'}
            </p>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  const updated = detachTemplateToScratch(site, 'scratch_blocks', {
                    clearBlocks: true,
                    hideChrome: false,
                  });
                  setShowDetachDialog(false);
                  onApplySiteUpdate(
                    updated,
                    lang === 'id'
                      ? `Template dilepas — ${site.hostname} kini di Mode DIY Kanvas 0 Blok.`
                      : `Template detached — ${site.hostname} is now on a 0-Block DIY Canvas.`,
                    'canvas'
                  );
                }}
                className="w-full p-3 rounded-lg border-2 border-blue-600 bg-blue-600/5 hover:bg-blue-600/10 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 text-xs font-bold text-blue-700 dark:text-blue-300">
                  <Layers className="w-4 h-4 shrink-0" />
                  <span>
                    {lang === 'id'
                      ? 'Kosongkan ke Kanvas 0 Blok (Visual DIY)'
                      : 'Clear to 0-Block Visual DIY Canvas'}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                  {lang === 'id'
                    ? 'Menghapus blok bawaan template, mempertahankan Header/Footer layanan (bisa di-toggle bebas).'
                    : 'Clears template blocks while keeping toggleable Header/Footer chrome.'}
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  const updated = detachTemplateToScratch(site, 'scratch_code', {
                    clearBlocks: true,
                    hideChrome: true,
                  });
                  setShowDetachDialog(false);
                  onApplySiteUpdate(
                    updated,
                    lang === 'id'
                      ? `Template dilepas — ${site.hostname} kini di Mode Pure HTML/CSS/JS DIY.`
                      : `Template detached — ${site.hostname} is now in Pure HTML/CSS/JS DIY mode.`,
                    'code'
                  );
                }}
                className="w-full p-3 rounded-lg border border-slate-200 dark:border-[#2A303E] hover:border-blue-500 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                  <Code2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>
                    {lang === 'id'
                      ? 'Alihkan ke Pure HTML/CSS/JS DIY (Halaman Penuh)'
                      : 'Switch to Pure HTML/CSS/JS Full-Page DIY'}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                  {lang === 'id'
                    ? 'Menonaktifkan Header/Footer bawaan dan membuka Editor Kode Kustom halaman penuh.'
                    : 'Hides default Header/Footer chrome and opens full-page Code Studio.'}
                </p>
              </button>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowDetachDialog(false)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1E2330] cursor-pointer"
              >
                {lang === 'id' ? 'Batal' : 'Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Section 1: Service-Isolated Template Catalog */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <LayoutTemplate className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>
                  {lang === 'id'
                    ? `Koleksi Template Khusus ${meta.name} (${serviceTemplates.length})`
                    : `${meta.name} Dedicated Templates (${serviceTemplates.length})`}
                </span>
              </h3>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {lang === 'id'
                  ? `Hanya menampilkan template milik ${meta.name} (${meta.domainHint}). Setelan tiap template berdiri sendiri untuk situs ini dan tidak bercampur lintas layanan.`
                  : `Showing templates strictly scoped to ${meta.name} (${meta.domainHint}). Each template keeps isolated settings for this site without cross-service syncing.`}
              </p>
            </div>

            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
              <Lock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>
                {lang === 'id' ? 'Terkunci ke layanan ini' : 'Isolated to this service'}
              </span>
            </div>
          </div>

          {/* Search & Multi-Filter Controls */}
          <div className="space-y-2.5">
            {/* Search Input Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder={
                    lang === 'id'
                      ? `Cari dari ${serviceTemplates.length} template ${meta.name} (nama, kategori, gaya layout)...`
                      : `Search ${serviceTemplates.length} ${meta.name} templates (name, category, layout style)...`
                  }
                  aria-label={lang === 'id' ? 'Cari template' : 'Search templates'}
                  className="w-full pl-8 pr-8 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                />
                {searchQuery.trim().length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setPage(1);
                    }}
                    aria-label={lang === 'id' ? 'Bersihkan pencarian' : 'Clear search'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                {lang === 'id'
                  ? `Menampilkan ${pagination.startIndex}–${pagination.endIndex} dari ${visibleTemplates.length} template`
                  : `Showing ${pagination.startIndex}–${pagination.endIndex} of ${visibleTemplates.length} templates`}
              </div>
            </div>

            {/* Style Family Architecture Filter */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mr-1 inline-flex items-center gap-1">
                <LayoutGrid className="w-3 h-3" />
                <span>{lang === 'id' ? 'Gaya Layout:' : 'Layout Style:'}</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setSelectedStyleFamily('all');
                  setPage(1);
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                  selectedStyleFamily === 'all'
                    ? 'border-slate-900 dark:border-white bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                    : 'border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-[#3A4256]'
                }`}
              >
                {lang === 'id' ? `Semua Gaya (${serviceTemplates.length})` : `All Styles (${serviceTemplates.length})`}
              </button>
              {STYLE_FAMILY_OPTIONS.map((fam) => {
                const count = serviceTemplates.filter(
                  (t) => (t.styleFamily ?? 'standard') === fam.id
                ).length;
                if (count === 0) return null;
                return (
                  <button
                    key={fam.id}
                    type="button"
                    onClick={() => {
                      setSelectedStyleFamily(fam.id);
                      setPage(1);
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                      selectedStyleFamily === fam.id
                        ? 'border-slate-900 dark:border-white bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                        : 'border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-[#3A4256]'
                    }`}
                  >
                    {lang === 'id' ? fam.labelId : fam.labelEn} ({count})
                  </button>
                );
              })}
            </div>

            {/* Intra-service canonical category filter (8 clean categories per service) */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('all');
                  setPage(1);
                }}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                  effectiveCategory === 'all'
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-[#3A4256]'
                }`}
              >
                {lang === 'id' ? `Semua Kategori (${serviceTemplates.length})` : `All Categories (${serviceTemplates.length})`}
              </button>
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer border transition-colors tabular-nums ${
                    effectiveCategory === cat
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-[#3A4256]'
                  }`}
                >
                  {cat} ({categoryCounts[cat] ?? 0})
                </button>
              ))}
            </div>
          </div>
        </div>

        {visibleTemplates.length === 0 ? (
          <div className="p-8 rounded-xl border border-dashed border-slate-300 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-center space-y-2.5">
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {lang === 'id'
                ? 'Tidak ada template yang cocok dengan kata kunci atau filter yang dipilih.'
                : 'No templates match your current search or filter selection.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('all');
                setSelectedStyleFamily('all');
                setPage(1);
              }}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              {lang === 'id' ? 'Reset Semua Filter' : 'Reset All Filters'}
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {pagination.items.map((tpl) => {
                const isActive = site.templateId === tpl.id;
                return (
                  <div
                    key={tpl.id}
                    className={`rounded-xl border p-4 flex flex-col justify-between transition-colors ${
                      isActive
                        ? 'border-blue-600 bg-blue-600/5 dark:bg-blue-500/10'
                        : 'border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C]'
                    }`}
                  >
                    <div>
                      <TemplateWireframePreview tpl={tpl} />

                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        {tpl.category} · {tpl.theme.surfaceMode}
                      </div>
                      <h4 className="mt-1 font-display text-sm font-semibold text-slate-900 dark:text-white">
                        {tpl.name}
                      </h4>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {tpl.tagline}
                      </p>
                      <p className="mt-2 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        {summarizeTemplateDefaults(tpl, lang)}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewTemplate(tpl)}
                        className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] hover:border-blue-500 bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        <span>{lang === 'id' ? 'Pratinjau Live' : 'Live Preview'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPendingTemplate(tpl)}
                        className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                          isActive
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-900 dark:bg-[#232938] hover:bg-blue-600 text-white'
                        }`}
                      >
                        {isActive && <Check className="w-3.5 h-3.5" />}
                        <span>
                          {isActive
                            ? lang === 'id'
                              ? 'Aktif (Opsi)'
                              : 'Active (Options)'
                            : lang === 'id'
                              ? 'Pilih Template'
                              : 'Select Template'}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 5-Step Pagination & See All Bar */}
            {visibleTemplates.length > 5 && (
              <div className="p-3 rounded-xl border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-slate-600 dark:text-slate-300">
                  <span>{lang === 'id' ? 'Per halaman:' : 'Per page:'}</span>
                  {TEMPLATE_PAGE_SIZE_OPTIONS.map((sizeOpt) => (
                    <button
                      key={sizeOpt}
                      type="button"
                      onClick={() => {
                        setShowAllTemplates(false);
                        setPageSize(sizeOpt);
                        setPage(1);
                      }}
                      className={`px-2 py-1 rounded border text-[11px] font-semibold tabular-nums cursor-pointer transition-colors ${
                        !showAllTemplates && pageSize === sizeOpt
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-200 dark:border-[#2A303E] text-slate-700 dark:text-slate-300 hover:border-blue-500'
                      }`}
                    >
                      {sizeOpt}
                    </button>
                  ))}
                  {!showAllTemplates && pagination.endIndex < visibleTemplates.length && (
                    <button
                      type="button"
                      onClick={() => {
                        setPage(1);
                        setPageSize((prev) => Math.min(visibleTemplates.length, prev + 5));
                      }}
                      className="px-2.5 py-1 rounded border border-slate-200 dark:border-[#2A303E] hover:border-blue-500 text-[11px] font-semibold text-blue-600 dark:text-blue-400 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {lang === 'id' ? '+5 Lagi' : '+5 More'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setShowAllTemplates((prev) => !prev);
                      setPage(1);
                    }}
                    className={`px-2.5 py-1 rounded border text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      showAllTemplates
                        ? 'border-slate-900 dark:border-white bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                        : 'border-slate-200 dark:border-[#2A303E] text-slate-700 dark:text-slate-200 hover:border-blue-500'
                    }`}
                  >
                    {showAllTemplates
                      ? lang === 'id'
                        ? 'Ringkas (5/hal)'
                        : 'Paginate (5/page)'
                      : lang === 'id'
                        ? `Lihat Semua (${visibleTemplates.length})`
                        : `See All (${visibleTemplates.length})`}
                  </button>
                </div>

                {!showAllTemplates && pagination.totalPages > 1 && (
                  <div className="flex items-center gap-2 text-xs font-mono tabular-nums shrink-0">
                    <button
                      type="button"
                      disabled={!pagination.hasPrevPage}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-[#2A303E] text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:border-blue-500 inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>{lang === 'id' ? 'Seb.' : 'Prev'}</span>
                    </button>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {lang === 'id'
                        ? `Hal ${pagination.page} / ${pagination.totalPages}`
                        : `Page ${pagination.page} / ${pagination.totalPages}`}
                    </span>
                    <button
                      type="button"
                      disabled={!pagination.hasNextPage}
                      onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                      className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-[#2A303E] text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:border-blue-500 inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <span>{lang === 'id' ? 'Ber.' : 'Next'}</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Safe 2-Option Template Switch Confirmation Dialog */}
      {pendingTemplate && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={
            lang === 'id'
              ? `Terapkan template ${pendingTemplate.name}`
              : `Apply template ${pendingTemplate.name}`
          }
        >
          <div className="w-full max-w-lg rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] p-5 sm:p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[11px] text-blue-600 dark:text-blue-400">
                  {meta.name} · {getLayoutStyleLabel(pendingTemplate.service, pendingTemplate.defaultSettings.layoutStyle, lang)}
                </p>
                <h4 className="mt-0.5 font-display text-base font-bold text-slate-900 dark:text-white">
                  {lang === 'id'
                    ? `Terapkan "${pendingTemplate.name}"?`
                    : `Apply "${pendingTemplate.name}"?`}
                </h4>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {lang === 'id'
                    ? 'Pilih bagaimana template baru ini diterapkan ke situs Anda. Artikel Go-Blog dan katalog produk VZ Business tidak akan dihapus.'
                    : 'Choose how to apply this template to your site. Published Go-Blog posts and VZ Business products are never deleted.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingTemplate(null)}
                aria-label="Tutup dialog terapkan template"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-[#1E2330] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  const updated = applyTemplateToSite(site, pendingTemplate.id, {
                    mode: 'style_only',
                  });
                  onApplySiteUpdate(
                    updated,
                    lang === 'id'
                      ? `Layout & gaya "${pendingTemplate.name}" diterapkan ke ${site.hostname} (konten blok tetap aman).`
                      : `Layout & style of "${pendingTemplate.name}" applied to ${site.hostname} (blocks preserved).`
                  );
                  setPendingTemplate(null);
                }}
                className="w-full p-3.5 rounded-xl border-2 border-blue-600 bg-blue-600/5 hover:bg-blue-600/10 text-left cursor-pointer transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>
                      {lang === 'id'
                        ? 'Terapkan Layout & Gaya Saja (Konten Aman)'
                        : 'Apply Layout & Style Only (Keep Content)'}
                    </span>
                  </span>
                  <span className="font-mono text-[10px] font-semibold text-blue-600 dark:text-blue-400 shrink-0">
                    {lang === 'id' ? 'Disarankan' : 'Recommended'}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  {lang === 'id'
                    ? 'Mengganti arsitektur layout (sidebar, bento, portal, broadsheet, dll.), warna, dan tipografi sambil mempertahankan seluruh teks & blok yang sudah Anda tulis.'
                    : 'Switches structural layout, colors, and typography while preserving all existing section blocks and written copy.'}
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  const updated = applyTemplateToSite(site, pendingTemplate.id, {
                    mode: 'replace_blocks',
                  });
                  onApplySiteUpdate(
                    updated,
                    lang === 'id'
                      ? `Template "${pendingTemplate.name}" beserta blok bawaannya diterapkan ke ${site.hostname}.`
                      : `Template "${pendingTemplate.name}" with fresh starter blocks applied to ${site.hostname}.`
                  );
                  setPendingTemplate(null);
                }}
                className="w-full p-3.5 rounded-xl border border-slate-200 dark:border-[#2A303E] hover:border-slate-400 dark:hover:border-[#424B61] text-left cursor-pointer transition-colors"
              >
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  {lang === 'id'
                    ? 'Terapkan + Reset Blok Bawaan Template'
                    : 'Apply + Reset Starter Blocks'}
                </div>
                <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  {lang === 'id'
                    ? 'Mengganti layout, gaya, dan menyusun ulang blok halaman memakai contoh awal dari template ini (artikel & produk tetap aman).'
                    : 'Replaces page blocks with the starter block set for this template (published articles and products stay intact).'}
                </p>
              </button>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setPendingTemplate(null)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1E2330] cursor-pointer"
              >
                {lang === 'id' ? 'Batal' : 'Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Section 1B: Community Templates & Submit Your Template for Admin Approval */}
      <section className="pt-6 border-t border-slate-200 dark:border-[#232732] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>
                {lang === 'id'
                  ? `Template Komunitas Terverifikasi — Khusus ${meta.name} (${communityTemplates.length})`
                  : `Approved Community Templates — ${meta.name} (${communityTemplates.length})`}
              </span>
            </h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              {lang === 'id'
                ? 'Template karya pengguna yang telah melewati sanitasi kode & disetujui Admin/Owner. Anda juga dapat mengajukan desain situs ini ke katalog publik.'
                : 'User-submitted templates sanitized and approved by the Admin/Owner. You can also submit this site design to the public catalog.'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setShowSubmitForm((prev) => !prev);
              setSubmitError(null);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>
              {showSubmitForm
                ? 'Tutup Form Pengajuan'
                : 'Ajukan Situs Ini sebagai Template Publik'}
            </span>
          </button>
        </div>

        {submitFeedback && (
          <div
            role="status"
            className="p-3.5 rounded-xl border border-emerald-300 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-300"
          >
            {submitFeedback}
          </div>
        )}

        {showSubmitForm && (
          <form
            onSubmit={handleSubmitCommunityTemplate}
            className="p-4 rounded-xl border border-blue-200 dark:border-blue-900/50 bg-blue-50/40 dark:bg-[#131823] space-y-3 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>
                  Pengajuan Template Komunitas ({meta.name}) — Moderasi Admin
                </span>
              </div>
              <span className="font-mono text-[11px] text-slate-500">
                Sumber: {site.hostname}
              </span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              Demi keamanan semua pengguna, sistem otomatis menghapus skrip kustom (HTML/CSS/JS), slot iklan eksternal, ID Analytics, token webhook, dan custom domain sebelum dikirim ke antrean persetujuan Admin.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Template Publik
                </label>
                <input
                  type="text"
                  required
                  value={submitName}
                  onChange={(e) => setSubmitName(e.target.value)}
                  placeholder="Contoh: Portofolio Arsitek Modern"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#0B0D11] text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Kategori Template
                </label>
                <input
                  type="text"
                  value={submitCategory}
                  onChange={(e) => setSubmitCategory(e.target.value)}
                  placeholder="Komunitas / Kreatif / UMKM"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#0B0D11] text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Email Login SSO Pembuat (Bukan @imy.li / mail.vz.gay)
                </label>
                <input
                  type="email"
                  required
                  value={submitEmail}
                  onChange={(e) => setSubmitEmail(e.target.value)}
                  placeholder="kreator@gmail.com"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#0B0D11] text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Kreator Ditampilkan
                </label>
                <input
                  type="text"
                  value={submitAuthorName}
                  onChange={(e) => setSubmitAuthorName(e.target.value)}
                  placeholder="Nama atau Studio Anda"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#0B0D11] text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Deskripsi Singkat Template
              </label>
              <input
                type="text"
                required
                value={submitDesc}
                onChange={(e) => setSubmitDesc(e.target.value)}
                placeholder="Jelaskan keunggulan tata letak dan kegunaan template ini..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#0B0D11] text-slate-900 dark:text-white"
              />
            </div>

            {submitError && (
              <div
                role="alert"
                className="p-2.5 rounded-lg border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300"
              >
                {submitError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                type="submit"
                disabled={submittingTpl}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 disabled:opacity-50 text-white font-semibold cursor-pointer"
              >
                {submittingTpl ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>Kirim Pengajuan ke Admin</span>
              </button>
            </div>
          </form>
        )}

        {communityTemplates.length === 0 ? (
          <div className="p-6 rounded-xl border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] text-xs text-slate-500 text-center">
            Belum ada template komunitas yang disetujui untuk layanan {meta.name}. Jadilah yang pertama mengajukan!
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {communityTemplates.map((ct) => {
              const isApplied = site.templateId === ct.id;
              return (
                <div
                  key={ct.id}
                  className={`rounded-xl border p-4 flex flex-col justify-between transition-colors ${
                    isApplied
                      ? 'border-blue-600 bg-blue-600/5 dark:bg-blue-500/10'
                      : 'border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-500">
                      <span>{ct.category}</span>
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                        <ShieldCheck className="w-3 h-3" />
                        Approved
                      </span>
                    </div>
                    <h4 className="mt-1.5 font-display text-sm font-semibold text-slate-900 dark:text-white">
                      {ct.name}
                    </h4>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {ct.description}
                    </p>
                    <p className="mt-2 font-mono text-[10px] text-slate-500">
                      Oleh {ct.submittedByName} · {ct.blocks.length} blok · {ct.theme.surfaceMode}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const updated = applyCommunityTemplateToSite(site, ct);
                      onApplySiteUpdate(
                        updated,
                        `Template komunitas "${ct.name}" diterapkan ke ${site.hostname}.`
                      );
                    }}
                    className="mt-4 w-full py-2 px-3 rounded-lg bg-slate-900 dark:bg-[#232938] hover:bg-blue-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    Terapkan Template Komunitas
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 2: Isolated Per-Service Template Settings */}
      <section className="pt-6 border-t border-slate-200 dark:border-[#232732] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>
                {lang === 'id' ? meta.settingsTitleId : meta.settingsTitleEn}
              </span>
            </h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {lang === 'id' ? meta.settingsDescId : meta.settingsDescEn}
            </p>
          </div>
          <button
            type="button"
            onClick={handleResetServiceSettings}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1E2330] whitespace-nowrap shrink-0 self-start cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>
              {lang === 'id' ? 'Reset Bawaan Template' : 'Reset Template Defaults'}
            </span>
          </button>
        </div>

        {/* Builder-only controls */}
        {site.service === 'builder' && (
          <div className="p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="md:col-span-2">
              <label
                htmlFor="builder-layout-style"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2"
              >
                {lang === 'id'
                  ? 'Kerangka Arsitektur Layout (Khusus Web Builder)'
                  : 'Structural Layout Architecture (Web Builder Only)'}
              </label>
              <select
                id="builder-layout-style"
                value={builderSettings.layoutStyle ?? 'classic_stack'}
                onChange={(e) => {
                  const nextLayout = e.target.value as BuilderLayoutStyle;
                  updateBuilderSettings(
                    { layoutStyle: nextLayout },
                    `Kerangka layout diubah ke ${getLayoutStyleLabel('builder', nextLayout, lang)}.`
                  );
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {BUILDER_LAYOUT_STYLES.map((styleId) => (
                  <option key={styleId} value={styleId}>
                    {lang === 'id'
                      ? `${BUILDER_LAYOUT_META[styleId].labelId} — ${BUILDER_LAYOUT_META[styleId].descId}`
                      : `${BUILDER_LAYOUT_META[styleId].labelEn} — ${BUILDER_LAYOUT_META[styleId].descEn}`}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                {lang === 'id' ? 'Lebar Kontainer Halaman' : 'Page Container Width'}
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['compact', lang === 'id' ? 'Ringkas' : 'Compact'],
                    ['standard', lang === 'id' ? 'Standar' : 'Standard'],
                    ['wide', lang === 'id' ? 'Lebar' : 'Wide'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() =>
                      updateBuilderSettings(
                        { containerWidth: val },
                        `Lebar kontainer diubah ke ${label}.`
                      )
                    }
                    className={`py-1.5 px-2.5 rounded-lg border text-xs font-medium cursor-pointer ${
                      builderSettings.containerWidth === val
                        ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                        : 'border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                {lang === 'id' ? 'Susunan Hero Utama' : 'Primary Hero Layout'}
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['split', 'Split'],
                    ['centered', lang === 'id' ? 'Terpusat' : 'Centered'],
                    ['editorial', 'Editorial'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() =>
                      updateBuilderSettings(
                        { heroVariant: val },
                        `Susunan hero diubah ke ${label}.`
                      )
                    }
                    className={`py-1.5 px-2.5 rounded-lg border text-xs font-medium cursor-pointer ${
                      builderSettings.heroVariant === val
                        ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                        : 'border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                {lang === 'id' ? 'Gaya Tombol CTA' : 'CTA Button Style'}
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    ['solid', lang === 'id' ? 'Solid Penuh' : 'Solid Fill'],
                    ['outline', lang === 'id' ? 'Garis Outline' : 'Outline Border'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() =>
                      updateBuilderSettings(
                        { ctaStyle: val },
                        `Gaya tombol CTA diubah ke ${label}.`
                      )
                    }
                    className={`py-1.5 px-2.5 rounded-lg border text-xs font-medium cursor-pointer ${
                      builderSettings.ctaStyle === val
                        ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                        : 'border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-200 dark:border-[#232732]">
              <div>
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {lang === 'id' ? 'Nomor Indeks Seksi (01 · 02 · 03)' : 'Section Index Numbers (01 · 02 · 03)'}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {lang === 'id'
                    ? 'Tampilkan penomoran struktural di awal setiap seksi halaman.'
                    : 'Prefix each content section with structured index numbering.'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={builderSettings.showSectionIndex}
                onClick={() =>
                  updateBuilderSettings(
                    { showSectionIndex: !builderSettings.showSectionIndex },
                    builderSettings.showSectionIndex
                      ? 'Nomor indeks seksi disembunyikan.'
                      : 'Nomor indeks seksi ditampilkan.'
                  )
                }
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer shrink-0 ${
                  builderSettings.showSectionIndex
                    ? 'bg-blue-600 text-white'
                    : 'border border-slate-300 dark:border-[#2A303E] text-slate-600 dark:text-slate-300'
                }`}
              >
                {builderSettings.showSectionIndex
                  ? lang === 'id'
                    ? 'Aktif'
                    : 'On'
                  : lang === 'id'
                    ? 'Mati'
                    : 'Off'}
              </button>
            </div>
          </div>
        )}

        {/* Business Marketplace-only controls */}
        {site.service === 'business' && (
          <div className="p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-5">
            <div>
              <label
                htmlFor="business-layout-style"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2"
              >
                {lang === 'id'
                  ? 'Kerangka Arsitektur Etalase (Khusus VZ Business Marketplace)'
                  : 'Storefront Layout Architecture (VZ Business Only)'}
              </label>
              <select
                id="business-layout-style"
                value={businessSettings.layoutStyle ?? 'classic_stack'}
                onChange={(e) => {
                  const nextLayout = e.target.value as BusinessLayoutStyle;
                  updateBusinessSettings(
                    { layoutStyle: nextLayout },
                    `Kerangka etalase diubah ke ${getLayoutStyleLabel('business', nextLayout, lang)}.`
                  );
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {BUSINESS_LAYOUT_STYLES.map((styleId) => (
                  <option key={styleId} value={styleId}>
                    {lang === 'id'
                      ? `${BUSINESS_LAYOUT_META[styleId].labelId} — ${BUSINESS_LAYOUT_META[styleId].descId}`
                      : `${BUSINESS_LAYOUT_META[styleId].labelEn} — ${BUSINESS_LAYOUT_META[styleId].descEn}`}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  {lang === 'id' ? 'Kolom Grid Katalog' : 'Catalog Grid Columns'}
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {([2, 3] as const).map((cols) => (
                    <button
                      key={cols}
                      type="button"
                      onClick={() =>
                        updateBusinessSettings(
                          { catalogColumns: cols },
                          `Grid katalog diubah ke ${cols} kolom.`
                        )
                      }
                      className={`py-1.5 px-2.5 rounded-lg border text-xs font-medium cursor-pointer tabular-nums ${
                        businessSettings.catalogColumns === cols
                          ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                          : 'border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {cols} {lang === 'id' ? 'Kolom' : 'Cols'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 p-3 rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-200 dark:border-[#232732]">
                <div>
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {lang === 'id' ? 'Tampilkan Sisa Stok' : 'Show Stock Count'}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {lang === 'id' ? 'Info stok per kartu produk' : 'Inventory count per item'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={businessSettings.showStockCount}
                  onClick={() =>
                    updateBusinessSettings(
                      { showStockCount: !businessSettings.showStockCount },
                      businessSettings.showStockCount
                        ? 'Jumlah stok disembunyikan dari katalog.'
                        : 'Jumlah stok ditampilkan di katalog.'
                    )
                  }
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer shrink-0 ${
                    businessSettings.showStockCount
                      ? 'bg-emerald-600 text-white'
                      : 'border border-slate-300 dark:border-[#2A303E] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {businessSettings.showStockCount
                    ? lang === 'id'
                      ? 'Aktif'
                      : 'On'
                    : lang === 'id'
                      ? 'Mati'
                      : 'Off'}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 p-3 rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-200 dark:border-[#232732]">
                <div>
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {lang === 'id' ? 'Tampilkan Kode SKU' : 'Show SKU Code'}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {lang === 'id' ? 'Ideal untuk grosir & gadget' : 'Ideal for B2B & electronics'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={businessSettings.showSku}
                  onClick={() =>
                    updateBusinessSettings(
                      { showSku: !businessSettings.showSku },
                      businessSettings.showSku
                        ? 'Kode SKU disembunyikan.'
                        : 'Kode SKU ditampilkan di kartu produk.'
                    )
                  }
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer shrink-0 ${
                    businessSettings.showSku
                      ? 'bg-emerald-600 text-white'
                      : 'border border-slate-300 dark:border-[#2A303E] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {businessSettings.showSku
                    ? lang === 'id'
                      ? 'Aktif'
                      : 'On'
                    : lang === 'id'
                      ? 'Mati'
                      : 'Off'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="biz-buy-label"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  {lang === 'id' ? 'Label Tombol Checkout Produk' : 'Product Checkout Button Label'}
                </label>
                <input
                  id="biz-buy-label"
                  type="text"
                  maxLength={40}
                  value={businessSettings.buyButtonLabel}
                  onChange={(e) =>
                    updateBusinessSettings(
                      { buyButtonLabel: e.target.value || 'Tambah ke Keranjang' },
                      'Label tombol beli diperbarui.'
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label
                  htmlFor="biz-promo-banner"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  {lang === 'id'
                    ? 'Banner Info Promo Katalog (Opsional)'
                    : 'Catalog Promo Strip (Optional)'}
                </label>
                <input
                  id="biz-promo-banner"
                  type="text"
                  maxLength={140}
                  placeholder={
                    lang === 'id'
                      ? 'Contoh: Gratis ongkir min. Rp100.000 · Pembayaran QRIS'
                      : 'e.g. Free shipping over Rp100,000 · Instant QRIS'
                  }
                  value={businessSettings.promoBanner}
                  onChange={(e) =>
                    updateBusinessSettings(
                      { promoBanner: e.target.value },
                      'Banner promo etalase diperbarui.'
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>
          </div>
        )}

        {/* Go-Blog-only controls */}
        {site.service === 'blog' && (
          <div className="p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-5">
            <div>
              <label
                htmlFor="blog-layout-style"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2"
              >
                {lang === 'id'
                  ? 'Kerangka Arsitektur Publikasi (Khusus Go-Blog)'
                  : 'Publication Layout Architecture (Go-Blog Only)'}
              </label>
              <select
                id="blog-layout-style"
                value={blogSettings.layoutStyle ?? 'classic_stack'}
                onChange={(e) => {
                  const nextLayout = e.target.value as BlogLayoutStyle;
                  updateBlogSettings(
                    { layoutStyle: nextLayout },
                    `Kerangka publikasi diubah ke ${getLayoutStyleLabel('blog', nextLayout, lang)}.`
                  );
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {BLOG_LAYOUT_STYLES.map((styleId) => (
                  <option key={styleId} value={styleId}>
                    {lang === 'id'
                      ? `${BLOG_LAYOUT_META[styleId].labelId} — ${BLOG_LAYOUT_META[styleId].descId}`
                      : `${BLOG_LAYOUT_META[styleId].labelEn} — ${BLOG_LAYOUT_META[styleId].descEn}`}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                {lang === 'id' ? 'Layout Feed Artikel Go-Blog' : 'Go-Blog Article Feed Layout'}
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['magazine', lang === 'id' ? 'Majalah (Sorotan)' : 'Magazine Lead'],
                    ['grid', lang === 'id' ? 'Grid 2 Kolom' : '2-Column Grid'],
                    ['list', lang === 'id' ? 'Daftar Editorial' : 'Editorial List'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() =>
                      updateBlogSettings(
                        { feedLayout: val },
                        `Layout feed blog diubah ke ${label}.`
                      )
                    }
                    className={`py-2 px-3 rounded-lg border text-xs font-medium cursor-pointer ${
                      blogSettings.feedLayout === val
                        ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                        : 'border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(
                [
                  {
                    key: 'showReadingTime' as const,
                    labelId: 'Estimasi Waktu Baca',
                    labelEn: 'Estimated Reading Time',
                    descId: 'Hitung otomatis durasi baca (~2 mnt baca)',
                    descEn: 'Auto-calculated reading duration',
                    checked: blogSettings.showReadingTime,
                  },
                  {
                    key: 'showAuthorMeta' as const,
                    labelId: 'Baris Penulis & Sumber',
                    labelEn: 'Author & Source Line',
                    descId: 'Tampilkan nama penulis dan sumber Auto-Post',
                    descEn: 'Display author name and Auto-Post source',
                    checked: blogSettings.showAuthorMeta,
                  },
                  {
                    key: 'showTags' as const,
                    labelId: 'Tag Topik Artikel',
                    labelEn: 'Article Topic Tags',
                    descId: 'Tampilkan daftar tag di bagian bawah kartu artikel',
                    descEn: 'Show topic tags along article footer',
                    checked: blogSettings.showTags,
                  },
                  {
                    key: 'showRssButton' as const,
                    labelId: 'Tautan RSS 2.0 di Header',
                    labelEn: 'Header RSS 2.0 Link',
                    descId: 'Akses cepat umpan RSS untuk pembaca berita',
                    descEn: 'Quick RSS feed shortcut in blog top bar',
                    checked: blogSettings.showRssButton,
                  },
                ] as const
              ).map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-3 p-3 rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-200 dark:border-[#232732]"
                >
                  <div>
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {lang === 'id' ? item.labelId : item.labelEn}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {lang === 'id' ? item.descId : item.descEn}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={item.checked}
                    onClick={() =>
                      updateBlogSettings(
                        { [item.key]: !item.checked },
                        `${lang === 'id' ? item.labelId : item.labelEn} ${
                          item.checked
                            ? lang === 'id'
                              ? 'dinonaktifkan.'
                              : 'disabled.'
                            : lang === 'id'
                              ? 'diaktifkan.'
                              : 'enabled.'
                        }`
                      )
                    }
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer shrink-0 ${
                      item.checked
                        ? 'bg-blue-600 text-white'
                        : 'border border-slate-300 dark:border-[#2A303E] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {item.checked
                      ? lang === 'id'
                        ? 'Aktif'
                        : 'On'
                      : lang === 'id'
                        ? 'Mati'
                        : 'Off'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Section 3: Service-Curated Visual Theme Presets */}
      <section className="pt-6 border-t border-slate-200 dark:border-[#232732] space-y-4">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Palette className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>
              {lang === 'id'
                ? `Preset Tema Visual Khusus ${meta.name}`
                : `${meta.name} Visual Theme Presets`}
            </span>
          </h3>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            {lang === 'id'
              ? 'Ubah palet warna dan tipografi khusus untuk situs ini tanpa mengubah susunan blok maupun setelan layanan lain.'
              : 'Swap palette and typography for this site without modifying blocks or other services.'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {serviceThemePresets.map((preset) => {
            const matches =
              site.theme.accentHex.toLowerCase() === preset.theme.accentHex.toLowerCase() &&
              site.theme.surfaceMode === preset.theme.surfaceMode &&
              site.theme.fontStyle === preset.theme.fontStyle;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() =>
                  onApplySiteUpdate(
                    { ...site, theme: { ...preset.theme } },
                    lang === 'id'
                      ? `Tema "${preset.name}" diterapkan ke ${site.hostname}.`
                      : `Theme "${preset.name}" applied to ${site.hostname}.`
                  )
                }
                className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                  matches
                    ? 'border-blue-600 bg-blue-600/5 dark:bg-blue-500/10'
                    : 'border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] hover:border-slate-300 dark:hover:border-[#32394A]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    {preset.name}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-black/15"
                      style={{ backgroundColor: preset.theme.accentHex }}
                    />
                    <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      {preset.theme.surfaceMode} · {preset.theme.fontStyle}
                    </span>
                  </div>
                </div>
                <p className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  {preset.description}
                </p>
              </button>
            );
          })}
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              {lang === 'id' ? 'Gaya Tipografi' : 'Typography Style'}
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['modern', 'Modern'],
                  ['editorial', 'Editorial'],
                  ['mono', 'Mono'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() =>
                    onApplySiteUpdate(
                      { ...site, theme: { ...site.theme, fontStyle: val } },
                      `Tipografi diubah ke ${label}.`
                    )
                  }
                  className={`py-1.5 px-2.5 rounded-lg border text-xs font-medium cursor-pointer ${
                    site.theme.fontStyle === val
                      ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                      : 'border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              {lang === 'id' ? 'Kelengkungan Sudut' : 'Corner Radius'}
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['sharp', lang === 'id' ? 'Tajam' : 'Sharp'],
                  ['medium', lang === 'id' ? 'Sedang' : 'Medium'],
                  ['soft', lang === 'id' ? 'Lembut' : 'Soft'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() =>
                    onApplySiteUpdate(
                      { ...site, theme: { ...site.theme, borderRadius: val } },
                      `Sudut tampilan diubah ke ${label}.`
                    )
                  }
                  className={`py-1.5 px-2.5 rounded-lg border text-xs font-medium cursor-pointer ${
                    site.theme.borderRadius === val
                      ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                      : 'border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: Advanced User Customization (Colors, Spacing, Typography Scale, Nav & Footer) */}
      <section className="pt-6 border-t border-slate-200 dark:border-[#232732] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {lang === 'id'
                ? 'Kustomisasi Desain & Branding Lanjutan'
                : 'Advanced Design & Branding Customization'}
            </h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              {lang === 'id'
                ? 'Atur token warna kustom, skala huruf, jarak antar seksi, tautan navigasi header, teks footer, serta ikon Favicon & OG Image khusus situs ini.'
                : 'Override custom color tokens, font scale, section spacing rhythm, header links, footer text, favicon, and OG image for this site.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              updateAdvancedDesign(
                DEFAULT_ADVANCED_DESIGN,
                lang === 'id'
                  ? 'Kustomisasi desain lanjutan dikembalikan ke bawaan.'
                  : 'Advanced design customization reset.'
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1E2330] whitespace-nowrap shrink-0 self-start cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{lang === 'id' ? 'Reset Token Kustom' : 'Reset Custom Tokens'}</span>
          </button>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-5">
          {/* VZ Desk Advanced Color Studio (HEX / RGBA / CMYK / Wheel / Pipette) + 18 Fonts & Custom Font Upload */}
          <VzDeskDesignStudioSection
            lang={lang}
            site={site}
            advDesign={advDesign}
            actorEmail={actorEmail}
            onApplySiteUpdate={onApplySiteUpdate}
            onMediaUploaded={onMediaUploaded}
          />

          {/* Custom Color Token Overrides */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {(
              [
                ['customBgHex', lang === 'id' ? 'Warna Latar Halaman' : 'Page Background', '#FAFAFA'],
                ['customSurfaceHex', lang === 'id' ? 'Warna Kartu / Surface' : 'Card Surface', '#FFFFFF'],
                ['customTextHex', lang === 'id' ? 'Warna Teks Utama' : 'Primary Text', '#0F172A'],
                ['secondaryAccentHex', lang === 'id' ? 'Aksen Sekunder' : 'Secondary Accent', '#0EA5E9'],
              ] as const
            ).map(([field, label, placeholder]) => {
              const currentHex = advDesign[field] ?? '';
              return (
                <div key={field}>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {label}
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      aria-label={label}
                      value={/^#[0-9a-fA-F]{6}$/.test(currentHex) ? currentHex : placeholder}
                      onChange={(e) =>
                        updateAdvancedDesign(
                          { [field]: e.target.value },
                          `${label} diperbarui.`
                        )
                      }
                      className="w-8 h-8 rounded border border-slate-200 dark:border-[#2A303E] bg-transparent cursor-pointer shrink-0"
                    />
                    <input
                      type="text"
                      value={currentHex}
                      placeholder={placeholder}
                      onChange={(e) =>
                        updateAdvancedDesign(
                          { [field]: e.target.value },
                          `${label} diperbarui.`
                        )
                      }
                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Font Scale & Section Spacing */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                {lang === 'id' ? 'Skala Ukuran Huruf' : 'Typography Scale'}
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['compact', lang === 'id' ? 'Ringkas (SM)' : 'Compact (SM)'],
                    ['normal', lang === 'id' ? 'Standar (MD)' : 'Default (MD)'],
                    ['relaxed', lang === 'id' ? 'Besar (LG)' : 'Large (LG)'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() =>
                      updateAdvancedDesign({ fontScale: val }, `Skala huruf diubah ke ${label}.`)
                    }
                    className={`py-1.5 px-2.5 rounded-lg border text-xs font-medium cursor-pointer ${
                      advDesign.fontScale === val
                        ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                        : 'border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                {lang === 'id' ? 'Jarak Antar Seksi' : 'Section Spacing Rhythm'}
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['compact', lang === 'id' ? 'Rapat' : 'Compact'],
                    ['comfortable', lang === 'id' ? 'Seimbang' : 'Comfortable'],
                    ['airy', lang === 'id' ? 'Lega' : 'Airy'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() =>
                      updateAdvancedDesign(
                        { sectionSpacing: val },
                        `Jarak seksi diubah ke ${label}.`
                      )
                    }
                    className={`py-1.5 px-2.5 rounded-lg border text-xs font-medium cursor-pointer ${
                      advDesign.sectionSpacing === val
                        ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                        : 'border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Default Site Header & Footer Visibility Toggles */}
          <div className="p-3.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                {lang === 'id'
                  ? 'Visibilitas Header & Footer Bawaan'
                  : 'Default Header & Footer Chrome'}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {lang === 'id'
                  ? 'Matikan header atau footer bawaan layanan jika ingin membangun navigasi dan kaki halaman 100% sendiri.'
                  : 'Toggle built-in service header or footer off when crafting 100% custom navigation and footer.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 shrink-0 text-xs text-slate-700 dark:text-slate-200">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={advDesign.showSiteHeader !== false}
                  onChange={(e) =>
                    onApplySiteUpdate(
                      {
                        ...site,
                        advancedDesign: {
                          ...advDesign,
                          showSiteHeader: e.target.checked,
                        },
                      },
                      e.target.checked
                        ? 'Header bawaan situs ditampilkan.'
                        : 'Header bawaan situs disembunyikan.',
                      'templates'
                    )
                  }
                  className="rounded border-slate-300"
                />
                <span>{lang === 'id' ? 'Tampilkan Header Bawaan' : 'Show Header'}</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={advDesign.showSiteFooter !== false}
                  onChange={(e) =>
                    onApplySiteUpdate(
                      {
                        ...site,
                        advancedDesign: {
                          ...advDesign,
                          showSiteFooter: e.target.checked,
                        },
                      },
                      e.target.checked
                        ? 'Footer bawaan situs ditampilkan.'
                        : 'Footer bawaan situs disembunyikan.',
                      'templates'
                    )
                  }
                  className="rounded border-slate-300"
                />
                <span>{lang === 'id' ? 'Tampilkan Footer Bawaan' : 'Show Footer'}</span>
              </label>
            </div>
          </div>

          {/* Custom Footer Text, Favicon & OG Image */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                {lang === 'id' ? 'Teks Footer Kustom' : 'Custom Footer Text'}
              </label>
              <input
                type="text"
                maxLength={180}
                value={advDesign.customFooterText}
                placeholder="© 2026 Nama Brand Anda"
                onChange={(e) =>
                  updateAdvancedDesign(
                    { customFooterText: e.target.value },
                    'Teks footer kustom diperbarui.'
                  )
                }
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Favicon URL (dari Aset / HTTPS)
              </label>
              <input
                type="text"
                value={advDesign.faviconUrl}
                placeholder="/api/media/... atau https://..."
                onChange={(e) =>
                  updateAdvancedDesign({ faviconUrl: e.target.value }, 'Favicon diperbarui.')
                }
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                OpenGraph Social Image URL
              </label>
              <input
                type="text"
                value={advDesign.ogImageUrl}
                placeholder="/api/media/... atau https://..."
                onChange={(e) =>
                  updateAdvancedDesign({ ogImageUrl: e.target.value }, 'OG Image diperbarui.')
                }
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* Custom Header Navigation Links */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {lang === 'id'
                  ? `Tautan Menu Header Kustom (${advDesign.customNavLinks.length}/6)`
                  : `Custom Header Nav Links (${advDesign.customNavLinks.length}/6)`}
              </span>
              {advDesign.customNavLinks.length < 6 && (
                <button
                  type="button"
                  onClick={() =>
                    updateAdvancedDesign(
                      {
                        customNavLinks: [
                          ...advDesign.customNavLinks,
                          {
                            id: `nav_${advDesign.customNavLinks.length + 1}`,
                            label: 'Kontak',
                            href: '#cta',
                          },
                        ],
                      },
                      'Tautan menu header ditambahkan.'
                    )
                  }
                  className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  + {lang === 'id' ? 'Tambah Tautan' : 'Add Link'}
                </button>
              )}
            </div>
            {advDesign.customNavLinks.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {advDesign.customNavLinks.map((lnk, idx) => (
                  <div key={lnk.id || idx} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={lnk.label}
                      placeholder="Label"
                      onChange={(e) => {
                        const next = advDesign.customNavLinks.map((item, i) =>
                          i === idx ? { ...item, label: e.target.value } : item
                        );
                        updateAdvancedDesign({ customNavLinks: next }, 'Menu header diperbarui.');
                      }}
                      className="w-28 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      value={lnk.href}
                      placeholder="#features atau https://..."
                      onChange={(e) => {
                        const next = advDesign.customNavLinks.map((item, i) =>
                          i === idx ? { ...item, href: e.target.value } : item
                        );
                        updateAdvancedDesign({ customNavLinks: next }, 'Menu header diperbarui.');
                      }}
                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const next = advDesign.customNavLinks.filter((_, i) => i !== idx);
                        updateAdvancedDesign({ customNavLinks: next }, 'Tautan menu dihapus.');
                      }}
                      className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-xs text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      <TemplatePreviewModal
        isOpen={previewTemplate !== null}
        lang={lang}
        template={previewTemplate}
        templatesList={serviceTemplates}
        activeSelectedId={site.templateId}
        onClose={() => setPreviewTemplate(null)}
        onChangePreviewTemplate={(nextTpl) => setPreviewTemplate(nextTpl)}
        onSelectTemplate={(chosenTpl) => {
          setPreviewTemplate(null);
          setPendingTemplate(chosenTpl);
        }}
        previewOptions={{
          existingSite: site,
        }}
      />
    </div>
  );
}
