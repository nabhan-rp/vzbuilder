'use client';

import Image from 'next/image';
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
  Lock,
  Maximize2,
  Minimize2,
  Search,
  X,
} from 'lucide-react';
import { STYLE_FAMILY_OPTIONS } from '@/lib/creativeTemplates';
import {
  getAllowedDomainsForService,
  sanitizeSlug,
  validateSiteSubdomain,
} from '@/lib/domainRules';
import { UI_COPY } from '@/lib/i18n';
import { writeCachedLegalConsent } from '@/lib/legalConsent';
import { SERVICE_BRANDS } from '@/lib/serviceBrand';
import {
  filterTemplatesCatalog,
  getTemplateCategoriesForService,
  getTemplateCategoryCounts,
  getTemplatesForService,
  paginateTemplatesCatalog,
  TEMPLATE_PAGE_SIZE_OPTIONS,
  type SiteTemplateDefinition,
} from '@/lib/templates';
import type {
  BuilderAccountMode,
  Language,
  LegalConsentRecord,
  ServiceType,
  SiteCreationMode,
  SiteProject,
  SiteStatus,
  SubdomainAvailabilityResult,
  TemplateStyleFamily,
  WildcardRootDomain,
} from '@/lib/types';
import { LegalConsentScrollBox } from './LegalConsentScrollBox';
import { SubdomainAvailabilityStatus } from './SubdomainAvailabilityStatus';
import {
  summarizeTemplateDefaults,
  TemplatePreviewModal,
  TemplateWireframePreview,
} from './TemplatePreviewModal';

interface CreateSiteModalProps {
  isOpen: boolean;
  lang: Language;
  presetService?: ServiceType;
  presetSlug?: string;
  presetRootDomain?: WildcardRootDomain;
  existingHostnames: string[];
  ownerEmail: string;
  getAuthHeaders?: () => Promise<Record<string, string>>;
  existingConsent?: LegalConsentRecord | null;
  onConsentSaved?: (record: LegalConsentRecord) => void;
  onCreated: (site: SiteProject, availabilityWarning?: string | null) => void;
  onClose: () => void;
}

export function CreateSiteModal({
  isOpen,
  lang,
  presetService,
  presetSlug,
  presetRootDomain,
  existingHostnames,
  ownerEmail,
  getAuthHeaders,
  existingConsent,
  onConsentSaved,
  onCreated,
  onClose,
}: CreateSiteModalProps) {
  const t = UI_COPY[lang].createModal;
  const initialService = presetService ?? 'builder';
  const initialMode: BuilderAccountMode =
    initialService === 'business' ? 'business' : 'personal';
  const initialRules = getAllowedDomainsForService(initialService, initialMode);
  const initialTemplates = getTemplatesForService(initialService);
  const initialRootDomain =
    presetRootDomain && initialRules.allowedDomains.includes(presetRootDomain)
      ? presetRootDomain
      : initialRules.defaultDomain;

  const [service, setService] = useState<ServiceType>(initialService);
  const [accountMode, setAccountMode] = useState<BuilderAccountMode>(initialMode);
  const [startMode, setStartMode] = useState<'scratch' | 'template'>('scratch');
  const [scratchVariant, setScratchVariant] = useState<'scratch_blocks' | 'scratch_code'>(
    'scratch_blocks'
  );
  const [showSiteHeader, setShowSiteHeader] = useState<boolean>(true);
  const [showSiteFooter, setShowSiteFooter] = useState<boolean>(true);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    initialTemplates[0]?.id ?? ''
  );
  const [templateSearchQuery, setTemplateSearchQuery] = useState('');
  const [templateStyleFilter, setTemplateStyleFilter] = useState<'all' | TemplateStyleFamily>(
    'all'
  );
  const [templateCategoryFilter, setTemplateCategoryFilter] = useState<string>('all');
  const [templatePage, setTemplatePage] = useState<number>(1);
  const [templatePageSize, setTemplatePageSize] = useState<number>(5);
  const [showAllModalTemplates, setShowAllModalTemplates] = useState<boolean>(false);
  const [isGalleryExpanded, setIsGalleryExpanded] = useState(false);
  const [previewTemplate, setPreviewTemplate] = useState<SiteTemplateDefinition | null>(null);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState(presetSlug ? sanitizeSlug(presetSlug) : '');
  const [slugTouched, setSlugTouched] = useState(Boolean(presetSlug));
  const [rootDomain, setRootDomain] = useState<WildcardRootDomain>(initialRootDomain);
  const [seoDescription, setSeoDescription] = useState('');
  const [initialStatus, setInitialStatus] = useState<SiteStatus>('published');
  const [consentScrolledToBottom, setConsentScrolledToBottom] = useState(false);
  const [consentChecked, setConsentChecked] = useState(false);
  const [liveChecking, setLiveChecking] = useState(false);
  const [liveAvailability, setLiveAvailability] =
    useState<SubdomainAvailabilityResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || previewTemplate) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, previewTemplate, submitting, onClose]);

  const effectiveService: ServiceType =
    service === 'builder' && accountMode === 'business' ? 'business' : service;
  const domainRules = getAllowedDomainsForService(effectiveService, accountMode);
  const serviceTemplates = getTemplatesForService(effectiveService);
  const serviceCategories = getTemplateCategoriesForService(effectiveService);
  const serviceCategoryCounts = getTemplateCategoryCounts(serviceTemplates);
  const effectiveCategoryFilter =
    templateCategoryFilter === 'all' || serviceCategories.includes(templateCategoryFilter)
      ? templateCategoryFilter
      : 'all';

  const effectiveTemplateId = serviceTemplates.some((tpl) => tpl.id === selectedTemplateId)
    ? selectedTemplateId
    : (serviceTemplates[0]?.id ?? '');
  const selectedTemplate =
    serviceTemplates.find((tpl) => tpl.id === effectiveTemplateId) ??
    serviceTemplates[0] ??
    null;

  const filteredTemplates = filterTemplatesCatalog(serviceTemplates, {
    query: templateSearchQuery,
    category: effectiveCategoryFilter,
    styleFamily: templateStyleFilter,
  });

  const modalPagination = paginateTemplatesCatalog(filteredTemplates, {
    page: templatePage,
    pageSize: templatePageSize,
    showAll: showAllModalTemplates,
  });

  const handleSelectService = (nextService: ServiceType) => {
    const nextMode: BuilderAccountMode =
      nextService === 'business' ? 'business' : 'personal';
    const rules = getAllowedDomainsForService(nextService, nextMode);
    const nextTemplates = getTemplatesForService(nextService);
    setService(nextService);
    setAccountMode(nextMode);
    setRootDomain(rules.defaultDomain);
    setSelectedTemplateId(nextTemplates[0]?.id ?? '');
    setTemplateSearchQuery('');
    setTemplateStyleFilter('all');
    setTemplateCategoryFilter('all');
    setTemplatePage(1);
    setServerError(null);
  };

  const handleSelectBuilderMode = (nextMode: BuilderAccountMode) => {
    setAccountMode(nextMode);
    const resolvedService: ServiceType = nextMode === 'business' ? 'business' : 'builder';
    const rules = getAllowedDomainsForService(resolvedService, nextMode);
    const nextTemplates = getTemplatesForService(resolvedService);
    setRootDomain(rules.defaultDomain);
    setSelectedTemplateId(nextTemplates[0]?.id ?? '');
    setTemplateSearchQuery('');
    setTemplateStyleFilter('all');
    setTemplateCategoryFilter('all');
    setTemplatePage(1);
    setServerError(null);
  };

  const liveValidation = validateSiteSubdomain({
    slug: slug || name,
    rootDomain,
    service: effectiveService,
    accountMode,
    existingHostnames,
  });

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);

    if (name.trim().length < 2) {
      setServerError('Nama situs minimal 2 karakter.');
      return;
    }
    if (!liveValidation.valid) {
      setServerError(liveValidation.errorMessage ?? 'Subdomain tidak valid.');
      return;
    }
    if (liveAvailability && !liveAvailability.canProceed) {
      setServerError(liveAvailability.message);
      return;
    }
    if (!consentScrolledToBottom || !consentChecked) {
      setServerError(
        lang === 'id'
          ? 'Harap gulir Syarat & Ketentuan serta Kebijakan Privasi hingga bawah lalu centang kotak persetujuan.'
          : 'Please scroll the Terms & Privacy document to the bottom and check the agreement box.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const authHeaders = getAuthHeaders ? await getAuthHeaders() : {};
      const creationMode: SiteCreationMode =
        startMode === 'template' ? 'template' : scratchVariant;
      const res = await fetch('/api/sites', {
        method: 'POST',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          service,
          accountMode,
          slug: liveValidation.normalizedSlug,
          rootDomain,
          creationMode,
          templateId: startMode === 'template' ? effectiveTemplateId : null,
          showSiteHeader: startMode === 'scratch' ? showSiteHeader : true,
          showSiteFooter: startMode === 'scratch' ? showSiteFooter : true,
          seoDescription: seoDescription.trim(),
          ownerEmail,
          initialStatus,
          legalConsentAccepted: consentChecked,
          legalScrolledToBottom: consentScrolledToBottom,
        }),
      });
      const data = (await res.json()) as {
        site?: SiteProject;
        legalConsent?: LegalConsentRecord | null;
        availabilityWarning?: string | null;
        error?: string;
      };
      if (!res.ok || !data.site) {
        setServerError(data.error ?? 'Gagal membuat situs.');
        return;
      }
      if (data.legalConsent) {
        writeCachedLegalConsent(data.legalConsent);
        onConsentSaved?.(data.legalConsent);
      }
      onCreated(data.site, data.availabilityWarning);
    } catch {
      setServerError('Kesalahan jaringan saat membuat situs.');
    } finally {
      setSubmitting(false);
    }
  };

  const serviceDisplayName =
    effectiveService === 'blog'
      ? 'Go-Blog'
      : effectiveService === 'business'
        ? 'Marketplace'
        : 'Web Builder';

  const modalWidthClass =
    startMode === 'template' && isGalleryExpanded
      ? 'w-[min(980px,calc(100vw-1.5rem))]'
      : 'w-[min(680px,calc(100vw-1.5rem))]';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={t.title}
    >
      <div
        className={`${modalWidthClass} rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] p-4 sm:p-6 space-y-4 sm:space-y-5 my-3 sm:my-6 max-h-[92vh] overflow-y-auto overflow-x-hidden transition-all`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              {t.title}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {t.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal buat situs"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-[#1E2330] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 min-w-0">
          {/* Step 1: Service Picker */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              {t.stepService}
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(
                [
                  { id: 'blog', label: 'Go-Blog', host: 'go-blog.vz.gay' },
                  { id: 'builder', label: 'Web Builder', host: 'builder.vz.gay' },
                  { id: 'business', label: 'Marketplace', host: 'business.vz.gay' },
                ] as const
              ).map(({ id, label, host }) => {
                const active = service === id;
                const brand = SERVICE_BRANDS[id];
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelectService(id)}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer min-w-0 ${
                      active
                        ? 'border-blue-600 bg-blue-600/5 dark:bg-blue-500/10'
                        : 'border-slate-200 dark:border-[#2A303E] hover:border-slate-300 dark:hover:border-[#394154]'
                    }`}
                  >
                    <Image
                      src={brand.logoPath}
                      alt={brand.brandName}
                      width={28}
                      height={28}
                      referrerPolicy="no-referrer"
                      className="w-7 h-7 rounded-lg object-cover border border-slate-200/80 dark:border-white/10"
                    />
                    <div className="mt-2 text-xs font-semibold text-slate-900 dark:text-white">
                      {label}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                      {brand.tagline}
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      {host}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Builder Personal vs Business/Marketplace option (per user spec) */}
          {service === 'builder' && (
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {t.builderModeLabel}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleSelectBuilderMode('personal')}
                  className={`px-3 py-2 rounded-lg border text-xs font-medium text-left transition-colors cursor-pointer ${
                    accountMode === 'personal'
                      ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                      : 'border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t.modePersonal}
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectBuilderMode('business')}
                  className={`px-3 py-2 rounded-lg border text-xs font-medium text-left transition-colors cursor-pointer ${
                    accountMode === 'business'
                      ? 'border-emerald-600 bg-emerald-600/10 text-emerald-700 dark:text-emerald-300'
                      : 'border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t.modeBusiness}
                </button>
              </div>
            </div>
          )}

          {/* Step 2: Start from Scratch (DIY Default) vs Service-Isolated Visual Template Gallery */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {lang === 'id' ? 'Cara Memulai Situs' : 'How Would You Like to Start?'}
              </label>
              <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                {lang === 'id' ? 'Template tidak wajib' : 'Template optional'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setStartMode('scratch')}
                aria-pressed={startMode === 'scratch'}
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  startMode === 'scratch'
                    ? 'border-blue-600 bg-blue-600/5 dark:bg-blue-500/10'
                    : 'border-slate-200 dark:border-[#2A303E] hover:border-slate-300 dark:hover:border-[#394154]'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                  <Code2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>
                    {lang === 'id'
                      ? 'Mulai dari 0 (Tanpa Template)'
                      : 'Start from Scratch (DIY)'}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 leading-snug">
                  {lang === 'id'
                    ? 'Kanvas bersih 0 blok atau kode HTML/CSS/JS murni tanpa bawaan template.'
                    : 'Clean 0-block canvas or pure HTML/CSS/JS without template defaults.'}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setStartMode('template')}
                aria-pressed={startMode === 'template'}
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  startMode === 'template'
                    ? 'border-blue-600 bg-blue-600/5 dark:bg-blue-500/10'
                    : 'border-slate-200 dark:border-[#2A303E] hover:border-slate-300 dark:hover:border-[#394154]'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                  <LayoutTemplate className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>
                    {lang === 'id'
                      ? `Pilih Template (${serviceTemplates.length})`
                      : `Choose Template (${serviceTemplates.length})`}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 leading-snug">
                  {lang === 'id'
                    ? `Galeri visual ${serviceDisplayName} dengan pratinjau interaktif Desktop & Mobile.`
                    : 'Visual starter gallery with interactive Desktop & Mobile live preview.'}
                </p>
              </button>
            </div>

            {startMode === 'scratch' ? (
              <div className="p-3 rounded-xl border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11] space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setScratchVariant('scratch_blocks');
                      setShowSiteHeader(true);
                      setShowSiteFooter(true);
                    }}
                    aria-pressed={scratchVariant === 'scratch_blocks'}
                    className={`px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                      scratchVariant === 'scratch_blocks'
                        ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                        : 'border-slate-200 dark:border-[#2A303E] text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <Layers className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {lang === 'id' ? 'Kanvas 0 Blok (Visual DIY)' : '0-Block Blank Canvas'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] opacity-80 leading-snug">
                      {lang === 'id'
                        ? '0 blok & 0 konten contoh. Susun blok visual sendiri.'
                        : '0 starter blocks & 0 demo items. Build visually from zero.'}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setScratchVariant('scratch_code');
                      setShowSiteHeader(false);
                      setShowSiteFooter(false);
                    }}
                    aria-pressed={scratchVariant === 'scratch_code'}
                    className={`px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                      scratchVariant === 'scratch_code'
                        ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                        : 'border-slate-200 dark:border-[#2A303E] text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <Code2 className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {lang === 'id' ? 'Pure HTML/CSS/JS DIY' : 'Pure HTML/CSS/JS DIY'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] opacity-80 leading-snug">
                      {lang === 'id'
                        ? 'Halaman penuh polos berbasis kode kustom terisolasi.'
                        : 'Full-viewport blank canvas powered by your custom code.'}
                    </p>
                  </button>
                </div>

                <div className="pt-2 border-t border-slate-200/80 dark:border-[#232732] flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                  <span className="font-medium">
                    {lang === 'id' ? 'Elemen bawaan layanan:' : 'Default site chrome:'}
                  </span>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showSiteHeader}
                        onChange={(e) => setShowSiteHeader(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      <span>{lang === 'id' ? 'Tampilkan Header' : 'Show Header'}</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showSiteFooter}
                        onChange={(e) => setShowSiteFooter(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      <span>{lang === 'id' ? 'Tampilkan Footer' : 'Show Footer'}</span>
                    </label>
                  </div>
                </div>
              </div>
            ) : (
              /* Scrollable Visual Template Gallery (replaces clipped native <select> dropdown) */
              <div className="p-3 sm:p-4 rounded-xl border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11] space-y-3">
                {/* Gallery Header + Expand Toggle */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <LayoutTemplate className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                      <span>
                        {lang === 'id'
                          ? `Galeri Template ${serviceDisplayName} (${filteredTemplates.length}/${serviceTemplates.length})`
                          : `${serviceDisplayName} Template Gallery (${filteredTemplates.length}/${serviceTemplates.length})`}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {lang === 'id'
                        ? 'Gulir kartu di bawah, saring sesuai gaya, atau klik Pratinjau untuk melihat tampilan penuh Desktop & Mobile.'
                        : 'Scroll the cards below, filter by style, or click Preview for a full Desktop & Mobile live demo.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsGalleryExpanded((prev) => !prev)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] hover:border-blue-500 text-[11px] font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isGalleryExpanded ? (
                      <>
                        <Minimize2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        <span>{lang === 'id' ? 'Ringkaskan Galeri' : 'Compact Gallery'}</span>
                      </>
                    ) : (
                      <>
                        <Maximize2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        <span>{lang === 'id' ? 'Perbesar Galeri' : 'Expand Gallery'}</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Selected Template Summary Banner */}
                {selectedTemplate && (
                  <div className="p-2.5 rounded-lg border border-blue-200 dark:border-blue-900/50 bg-blue-50/70 dark:bg-blue-950/25 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-3 h-3 rounded-xs shrink-0"
                        style={{ backgroundColor: selectedTemplate.theme.accentHex }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {lang === 'id' ? 'Dipilih: ' : 'Selected: '}
                          {selectedTemplate.name}
                        </div>
                        <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {selectedTemplate.category} · {summarizeTemplateDefaults(selectedTemplate, lang)}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setPreviewTemplate(selectedTemplate)}
                      className="px-2.5 py-1 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Eye className="w-3 h-3" />
                      <span>{lang === 'id' ? 'Pratinjau Live' : 'Live Preview'}</span>
                    </button>
                  </div>
                )}

                {/* Search Input + Style Family Filter + Category Filter */}
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={templateSearchQuery}
                      onChange={(e) => {
                        setTemplateSearchQuery(e.target.value);
                        setTemplatePage(1);
                      }}
                      placeholder={
                        lang === 'id'
                          ? `Cari dari ${serviceTemplates.length} template ${serviceDisplayName} (nama, kategori, bento, koran, dll.)...`
                          : `Search ${serviceTemplates.length} ${serviceDisplayName} templates (name, category, layout)...`
                      }
                      aria-label={lang === 'id' ? 'Cari nama template' : 'Search templates'}
                      className="w-full pl-8 pr-8 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    {templateSearchQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          setTemplateSearchQuery('');
                          setTemplatePage(1);
                        }}
                        aria-label={lang === 'id' ? 'Bersihkan pencarian' : 'Clear search'}
                        className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Style Family Horizontal Filter Bar */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 shrink-0 mr-0.5">
                      <LayoutGrid className="w-3 h-3" />
                      <span>{lang === 'id' ? 'Gaya:' : 'Style:'}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setTemplateStyleFilter('all');
                        setTemplatePage(1);
                      }}
                      className={`px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                        templateStyleFilter === 'all'
                          ? 'border-slate-900 dark:border-white bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                          : 'border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {lang === 'id'
                        ? `Semua Gaya (${serviceTemplates.length})`
                        : `All Styles (${serviceTemplates.length})`}
                    </button>
                    {STYLE_FAMILY_OPTIONS.map((fam) => {
                      const count = serviceTemplates.filter(
                        (tpl) => (tpl.styleFamily ?? 'standard') === fam.id
                      ).length;
                      if (count === 0) return null;
                      return (
                        <button
                          key={fam.id}
                          type="button"
                          onClick={() => {
                            setTemplateStyleFilter(fam.id);
                            setTemplatePage(1);
                          }}
                          className={`px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                            templateStyleFilter === fam.id
                              ? 'border-slate-900 dark:border-white bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                              : 'border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {lang === 'id' ? fam.labelId : fam.labelEn} ({count})
                        </button>
                      );
                    })}
                  </div>

                  {/* Category Horizontal Filter Bar */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    <button
                      type="button"
                      onClick={() => {
                        setTemplateCategoryFilter('all');
                        setTemplatePage(1);
                      }}
                      className={`px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                        effectiveCategoryFilter === 'all'
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {lang === 'id' ? `Semua Kategori (${serviceTemplates.length})` : `All Categories (${serviceTemplates.length})`}
                    </button>
                    {serviceCategories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          setTemplateCategoryFilter(cat);
                          setTemplatePage(1);
                        }}
                        className={`px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer border transition-colors tabular-nums ${
                          effectiveCategoryFilter === cat
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : 'border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {cat} ({serviceCategoryCounts[cat] ?? 0})
                      </button>
                    ))}
                  </div>
                </div>

                {/* Scrollable Mini Template Card Grid */}
                {filteredTemplates.length === 0 ? (
                  <div className="p-6 rounded-lg border border-dashed border-slate-300 dark:border-[#2A303E] text-center space-y-2">
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {lang === 'id'
                        ? 'Tidak ada template yang cocok dengan filter atau kata kunci pencarian Anda.'
                        : 'No templates match your current filter or search query.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setTemplateSearchQuery('');
                        setTemplateStyleFilter('all');
                        setTemplateCategoryFilter('all');
                        setTemplatePage(1);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      {lang === 'id'
                        ? `Tampilkan Semua ${serviceTemplates.length} Template`
                        : `Show All ${serviceTemplates.length} Templates`}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div
                      role="listbox"
                      aria-label={
                        lang === 'id'
                          ? `Daftar template ${serviceDisplayName}`
                          : `${serviceDisplayName} templates list`
                      }
                      className={`grid ${
                        isGalleryExpanded
                          ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 max-h-[420px]'
                          : 'grid-cols-1 sm:grid-cols-2 max-h-[300px] sm:max-h-[340px]'
                      } gap-2.5 overflow-y-auto pr-1`}
                    >
                      {modalPagination.items.map((tpl) => {
                        const isSelected = tpl.id === effectiveTemplateId;
                        return (
                          <div
                            key={tpl.id}
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => setSelectedTemplateId(tpl.id)}
                            className={`rounded-xl border p-3 flex flex-col justify-between transition-colors cursor-pointer ${
                              isSelected
                                ? 'border-2 border-blue-600 bg-blue-600/5 dark:bg-blue-500/10'
                                : 'border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] hover:border-slate-300 dark:hover:border-[#394154]'
                            }`}
                          >
                            <div>
                              <TemplateWireframePreview tpl={tpl} compact={!isGalleryExpanded} />
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                  {tpl.category} · {tpl.theme.surfaceMode}
                                </span>
                                {isSelected && (
                                  <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-blue-600 dark:text-blue-400 shrink-0">
                                    <Check className="w-3 h-3" />
                                    <span>{lang === 'id' ? 'Dipilih' : 'Selected'}</span>
                                  </span>
                                )}
                              </div>
                              <h4 className="mt-0.5 font-display text-xs font-bold text-slate-900 dark:text-white leading-snug">
                                {tpl.name}
                              </h4>
                              <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2 leading-snug">
                                {tpl.tagline}
                              </p>
                              <p className="mt-1.5 font-mono text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                {summarizeTemplateDefaults(tpl, lang)}
                              </p>
                            </div>

                            <div className="mt-3 pt-2 border-t border-slate-100 dark:border-[#1E2330] flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setPreviewTemplate(tpl);
                                }}
                                className="flex-1 py-1.5 px-2.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-slate-50 dark:bg-[#191E2A] hover:border-blue-500 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Eye className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                                <span>{lang === 'id' ? 'Pratinjau' : 'Preview'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedTemplateId(tpl.id);
                                }}
                                className={`flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                                  isSelected
                                    ? 'bg-blue-600 text-white'
                                    : 'bg-slate-900 dark:bg-[#232938] hover:bg-blue-600 text-white'
                                }`}
                              >
                                {isSelected && <Check className="w-3 h-3" />}
                                <span>
                                  {isSelected
                                    ? lang === 'id'
                                      ? 'Aktif'
                                      : 'Active'
                                    : lang === 'id'
                                      ? 'Pilih'
                                      : 'Select'}
                                </span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* 5-Step Pagination & See All Controls inside Modal */}
                    {filteredTemplates.length > 5 && (
                      <div className="pt-2 border-t border-slate-200 dark:border-[#232732] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                        <div className="flex flex-wrap items-center gap-1">
                          {TEMPLATE_PAGE_SIZE_OPTIONS.map((sz) => (
                            <button
                              key={sz}
                              type="button"
                              onClick={() => {
                                setShowAllModalTemplates(false);
                                setTemplatePageSize(sz);
                                setTemplatePage(1);
                              }}
                              className={`px-1.5 py-0.5 rounded border tabular-nums cursor-pointer ${
                                !showAllModalTemplates && templatePageSize === sz
                                  ? 'border-blue-600 bg-blue-600 text-white'
                                  : 'border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {sz}
                            </button>
                          ))}
                          {!showAllModalTemplates && modalPagination.endIndex < filteredTemplates.length && (
                            <button
                              type="button"
                              onClick={() => {
                                setTemplatePage(1);
                                setTemplatePageSize((prev) => Math.min(filteredTemplates.length, prev + 5));
                              }}
                              className="px-2 py-0.5 rounded border border-slate-200 dark:border-[#2A303E] text-blue-600 dark:text-blue-400 font-semibold cursor-pointer"
                            >
                              +5
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setShowAllModalTemplates((prev) => !prev);
                              setTemplatePage(1);
                            }}
                            className={`px-2 py-0.5 rounded border font-semibold cursor-pointer ${
                              showAllModalTemplates
                                ? 'border-slate-900 dark:border-white bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                                : 'border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {showAllModalTemplates
                              ? lang === 'id'
                                ? '5/hal'
                                : '5/pg'
                              : lang === 'id'
                                ? `Semua (${filteredTemplates.length})`
                                : `All (${filteredTemplates.length})`}
                          </button>
                        </div>

                        {!showAllModalTemplates && modalPagination.totalPages > 1 && (
                          <div className="flex items-center gap-1.5 tabular-nums">
                            <button
                              type="button"
                              disabled={!modalPagination.hasPrevPage}
                              onClick={() => setTemplatePage((p) => Math.max(1, p - 1))}
                              className="p-1 rounded border border-slate-200 dark:border-[#2A303E] disabled:opacity-40 cursor-pointer"
                              aria-label="Halaman sebelumnya"
                            >
                              <ChevronLeft className="w-3.5 h-3.5" />
                            </button>
                            <span className="text-slate-500 dark:text-slate-400">
                              {modalPagination.page}/{modalPagination.totalPages}
                            </span>
                            <button
                              type="button"
                              disabled={!modalPagination.hasNextPage}
                              onClick={() =>
                                setTemplatePage((p) => Math.min(modalPagination.totalPages, p + 1))
                              }
                              className="p-1 rounded border border-slate-200 dark:border-[#2A303E] disabled:opacity-40 cursor-pointer"
                              aria-label="Halaman berikutnya"
                            >
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Site Name */}
          <div>
            <label
              htmlFor="create-site-name"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1"
            >
              {t.siteNameLabel}
            </label>
            <input
              id="create-site-name"
              type="text"
              required
              value={name}
              onChange={(e) => {
                const val = e.target.value;
                setName(val);
                if (!slugTouched) {
                  setSlug(sanitizeSlug(val));
                }
              }}
              placeholder={t.siteNamePlaceholder}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          {/* Automatic Subdomain Selector */}
          <div className="space-y-1.5">
            <label
              htmlFor="create-site-slug"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              {t.subdomainLabel}
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="create-site-slug"
                type="text"
                required
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(sanitizeSlug(e.target.value));
                }}
                placeholder={t.slugPlaceholder}
                className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <div className="relative sm:w-48">
                <select
                  aria-label="Pilih root domain wildcard"
                  value={rootDomain}
                  disabled={domainRules.locked}
                  onChange={(e) => setRootDomain(e.target.value as WildcardRootDomain)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-sm text-slate-900 dark:text-white disabled:opacity-75 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {domainRules.allowedDomains.map((domain) => (
                    <option key={domain} value={domain}>
                      .{domain}
                    </option>
                  ))}
                </select>
                {domainRules.locked && (
                  <Lock className="w-3.5 h-3.5 text-slate-400 absolute right-8 top-1/2 -translate-y-1/2 pointer-events-none" />
                )}
              </div>
            </div>

            <div className="p-3 rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-200 dark:border-[#232732] space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-500 dark:text-slate-400">URL Aktif:</span>
                <span className="font-mono font-semibold text-blue-600 dark:text-blue-400 truncate">
                  https://{slug || 'subdomain'}.{rootDomain}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {lang === 'id' ? domainRules.reasonId : domainRules.reasonEn}
              </p>
              {slug.length > 0 && !liveValidation.valid && (
                <p className="text-[11px] font-medium text-red-600 dark:text-red-400 pt-1">
                  {liveValidation.errorMessage}
                </p>
              )}
            </div>

            <SubdomainAvailabilityStatus
              lang={lang}
              slug={slug || name}
              rootDomain={rootDomain}
              service={effectiveService}
              accountMode={accountMode}
              onSelectSuggestion={(altSlug) => {
                setSlugTouched(true);
                setSlug(altSlug);
                setServerError(null);
              }}
              onStateChange={({ checking, result }) => {
                setLiveChecking(checking);
                setLiveAvailability(result);
              }}
            />
          </div>

          {/* SEO Description */}
          <div>
            <label
              htmlFor="create-site-seo"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1"
            >
              {t.seoDescLabel}
            </label>
            <textarea
              id="create-site-seo"
              rows={2}
              value={seoDescription}
              onChange={(e) => setSeoDescription(e.target.value)}
              placeholder={t.seoDescPlaceholder}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          {/* Initial Status: Published vs Draft */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              {lang === 'id' ? 'Status Awal Situs' : 'Initial Site Status'}
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setInitialStatus('published')}
                className={`px-3 py-2 rounded-lg border text-xs font-medium text-left transition-colors cursor-pointer ${
                  initialStatus === 'published'
                    ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                    : 'border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300'
                }`}
              >
                {lang === 'id'
                  ? 'Terbitkan Langsung (Live di Subdomain)'
                  : 'Publish Immediately (Live Subdomain)'}
              </button>
              <button
                type="button"
                onClick={() => setInitialStatus('draft')}
                className={`px-3 py-2 rounded-lg border text-xs font-medium text-left transition-colors cursor-pointer ${
                  initialStatus === 'draft'
                    ? 'border-amber-600 bg-amber-600/10 text-amber-800 dark:text-amber-300'
                    : 'border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300'
                }`}
              >
                {lang === 'id'
                  ? 'Simpan sebagai Draf (Privat di Studio)'
                  : 'Save as Draft (Private in Studio)'}
              </button>
            </div>
          </div>

          <LegalConsentScrollBox
            lang={lang}
            ownerEmail={ownerEmail}
            existingConsent={existingConsent}
            onConsentChange={({ scrolledToBottom, checked }) => {
              setConsentScrolledToBottom(scrolledToBottom);
              setConsentChecked(checked);
              if (serverError) setServerError(null);
            }}
          />

          {serverError && (
            <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
              {serverError}
            </div>
          )}

          <div className="pt-2 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1E2330] cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={
                submitting ||
                liveChecking ||
                !consentScrolledToBottom ||
                !consentChecked ||
                (liveAvailability !== null && !liveAvailability.canProceed)
              }
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer"
            >
              {submitting
                ? t.submitting
                : initialStatus === 'draft'
                  ? lang === 'id'
                    ? 'Simpan Situs sebagai Draf'
                    : 'Create Site as Draft'
                  : t.submit}
            </button>
          </div>
        </form>
      </div>

      {/* Full-Screen Interactive Desktop & Mobile Template Preview Modal */}
      <TemplatePreviewModal
        isOpen={Boolean(previewTemplate)}
        lang={lang}
        template={previewTemplate}
        templatesList={filteredTemplates.length > 0 ? filteredTemplates : serviceTemplates}
        activeSelectedId={effectiveTemplateId}
        previewOptions={{
          siteName: name.trim() || undefined,
          slug: slug.trim() || undefined,
          rootDomain,
        }}
        onChangePreviewTemplate={(nextTpl) => setPreviewTemplate(nextTpl)}
        onSelectTemplate={(chosenTpl) => {
          setStartMode('template');
          setSelectedTemplateId(chosenTpl.id);
          setPreviewTemplate(null);
        }}
        onClose={() => setPreviewTemplate(null)}
      />
    </div>
  );
}

