import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { appendAuditLogs, createSiteAuditLogEntry } from '@/lib/auditLog';
import { resolveRequestActor } from '@/lib/auth0ServerAuth';
import {
  DEFAULT_BLOG_DAILY_FAIR_USE_LIMIT,
  DEFAULT_BLOG_FIXED_CAP_FALLBACK,
  getAllowedDomainsForService,
  validateSiteSubdomain,
} from '@/lib/domainRules';
import {
  CURRENT_LEGAL_VERSION,
  isValidConsentEmail,
  normalizeConsentEmail,
  upsertLegalConsentRecord,
} from '@/lib/legalConsent';
import { filterActiveSites, filterTrashedSites } from '@/lib/recycleBin';
import {
  hydrateWorkspaceStoreFromEdge,
  listAllClaimedHostnames,
  purgeExpiredRecycleBinOnServer,
  saveAuditLogToCloudflareEdge,
  saveLegalConsentToCloudflareEdge,
  syncSiteToCloudflareEdge,
  writeWorkspaceStore,
} from '@/lib/serverStore';
import { listIncomingSiteTransfersForActor } from '@/lib/siteOwnershipTransfer';
import { checkSubdomainAvailability } from '@/lib/subdomainChecker';
import {
  DEFAULT_ADVANCED_DESIGN,
  DEFAULT_BLOG_SETTINGS,
  DEFAULT_BUILDER_SETTINGS,
  DEFAULT_BUSINESS_SETTINGS,
  DEFAULT_CUSTOM_CODE,
  findTemplateForService,
} from '@/lib/templates';
import type {
  BuilderAccountMode,
  ServiceType,
  SiteBlock,
  SiteCreationMode,
  SiteProject,
  WildcardRootDomain,
} from '@/lib/types';

function createDefaultBlocks(
  name: string,
  hostname: string,
  service: ServiceType
): SiteBlock[] {
  if (service === 'blog') {
    return [
      {
        id: `blk_${crypto.randomUUID().slice(0, 8)}`,
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Go-Blog`,
        heading: name,
        subheading:
          'Publikasi artikel, catatan, dan riset dengan dukungan auto-posting terjadwal dan umpan RSS 2.0.',
        ctaLabel: 'Baca Artikel',
        ctaHref: '#blog-feed',
        alignment: 'left',
      },
      {
        id: `blk_${crypto.randomUUID().slice(0, 8)}`,
        type: 'blog_feed',
        visible: true,
        eyebrow: 'Tulisan Terbaru',
        heading: 'Arsip Artikel Terkini',
        subheading: 'Diterbitkan otomatis dari studio Go-Blog terjadwal.',
        alignment: 'left',
      },
    ];
  }

  if (service === 'business') {
    return [
      {
        id: `blk_${crypto.randomUUID().slice(0, 8)}`,
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · VZ Business SaaS`,
        heading: `${name} — Etalase Resmi`,
        subheading:
          'Pesan produk unggulan langsung dari etalase mandiri cepat dengan dukungan pembayaran QRIS.',
        ctaLabel: 'Lihat Produk',
        ctaHref: '#catalog',
        alignment: 'left',
      },
      {
        id: `blk_${crypto.randomUUID().slice(0, 8)}`,
        type: 'catalog',
        visible: true,
        eyebrow: 'Katalog Produk',
        heading: 'Produk Tersedia Hari Ini',
        subheading: 'Stok dan promo diperbarui langsung dari dasbor VZ Business.',
        alignment: 'left',
      },
      {
        id: `blk_${crypto.randomUUID().slice(0, 8)}`,
        type: 'cta',
        visible: true,
        eyebrow: 'Pemesanan Cepat',
        heading: 'Siap Memesan atau Kerja Sama Reseller?',
        subheading: 'Hubungi tim kami untuk penawaran grosir dan pengiriman seluruh Indonesia.',
        ctaLabel: 'Mulai Pesanan',
        ctaHref: '#catalog',
        alignment: 'center',
      },
    ];
  }

  return [
    {
      id: `blk_${crypto.randomUUID().slice(0, 8)}`,
      type: 'hero',
      visible: true,
      eyebrow: `${hostname} · VZ Web Builder`,
      heading: name,
      subheading:
        'Website modern cepat dengan tata letak modular dan auto-posting terjadwal.',
      ctaLabel: 'Pelajari Selengkapnya',
      ctaHref: '#features',
      alignment: 'left',
    },
    {
      id: `blk_${crypto.randomUUID().slice(0, 8)}`,
      type: 'features',
      visible: true,
      eyebrow: 'Keunggulan',
      heading: 'Dirancang untuk Kecepatan & Keterbacaan',
      items: [
        {
          id: 'item_1',
          title: 'Subdomain Instan',
          description: `Aktif langsung pada ${hostname} dengan perlindungan HTTPS penuh.`,
          meta: 'HTTPS Aktif',
        },
        {
          id: 'item_2',
          title: 'Auto-Posting Terjadwal',
          description: 'Jadwalkan pembaruan konten otomatis melalui penjadwal dan Webhook.',
          meta: 'Otomasi',
        },
        {
          id: 'item_3',
          title: 'Siap SEO & Sitemap',
          description: 'Metadata OpenGraph, canonical URL, dan Schema.org terbentuk otomatis.',
          meta: 'SEO',
        },
      ],
    },
  ];
}

export async function GET(req: NextRequest) {
  await purgeExpiredRecycleBinOnServer();
  const actor = await resolveRequestActor(req);
  if (!actor.authenticated || !actor.email) {
    return NextResponse.json(
      { error: 'Autentikasi akun SSO diperlukan untuk memuat daftar situs.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const store = await hydrateWorkspaceStoreFromEdge(actor.email);
  const actorEmail = actor.email.trim().toLowerCase();
  const visibleSites = actor.isLocalPreviewFallback
    ? store.sites
    : store.sites.filter(
        (s) =>
          s.ownerEmail.trim().toLowerCase() === actorEmail ||
          Boolean(
            s.collabShare?.collaborators?.some(
              (c) => c.email.trim().toLowerCase() === actorEmail
            )
          )
      );
  const activeSites = filterActiveSites(visibleSites);
  const trashedSites = filterTrashedSites(visibleSites);
  const incomingTransfers = listIncomingSiteTransfersForActor(store.sites, actorEmail, {
    includeAllPendingForLocalPreview: Boolean(actor.isLocalPreviewFallback),
  });
  return NextResponse.json(
    {
      sites: activeSites,
      total: activeSites.length,
      trashedCount: trashedSites.length,
      incomingTransfers,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: NextRequest) {
  try {
    await purgeExpiredRecycleBinOnServer();
    const actor = await resolveRequestActor(req);
    if (!actor.authenticated || !actor.email) {
      return NextResponse.json(
        { error: 'Autentikasi akun SSO diperlukan untuk membuat situs baru.' },
        { status: 401 }
      );
    }
    const body = (await req.json()) as {
      name?: unknown;
      service?: unknown;
      accountMode?: unknown;
      slug?: unknown;
      rootDomain?: unknown;
      creationMode?: unknown;
      templateId?: unknown;
      showSiteHeader?: unknown;
      showSiteFooter?: unknown;
      seoDescription?: unknown;
      ownerEmail?: unknown;
      initialStatus?: unknown;
      legalConsentAccepted?: unknown;
      legalScrolledToBottom?: unknown;
    };

    if (body.legalConsentAccepted !== true || body.legalScrolledToBottom !== true) {
      return NextResponse.json(
        {
          error:
            'Wajib membaca & menggulir Syarat & Ketentuan serta Kebijakan Privasi hingga bawah lalu mencentang persetujuan sebelum membuat situs baru.',
        },
        { status: 400 }
      );
    }

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (name.length < 2 || name.length > 80) {
      return NextResponse.json(
        { error: 'Nama situs wajib diisi (2–80 karakter).' },
        { status: 400 }
      );
    }

    const service: ServiceType =
      body.service === 'blog' || body.service === 'business' || body.service === 'builder'
        ? body.service
        : 'builder';

    const accountMode: BuilderAccountMode =
      service === 'business' || body.accountMode === 'business' ? 'business' : 'personal';

    const effectiveService: ServiceType =
      service === 'builder' && accountMode === 'business' ? 'business' : service;

    const rules = getAllowedDomainsForService(effectiveService, accountMode);
    const requestedRoot =
      typeof body.rootDomain === 'string'
        ? (body.rootDomain as WildcardRootDomain)
        : rules.defaultDomain;

    const store = await hydrateWorkspaceStoreFromEdge();
    const { activeHostnames, recycledHostnames } = await listAllClaimedHostnames();
    const allClaimed = [...activeHostnames, ...recycledHostnames];

    const validation = validateSiteSubdomain({
      slug: typeof body.slug === 'string' ? body.slug : name,
      rootDomain: requestedRoot,
      service: effectiveService,
      accountMode,
      existingHostnames: allClaimed,
    });

    if (!validation.valid) {
      return NextResponse.json(
        {
          error: validation.errorMessage ?? 'Subdomain tidak valid.',
          code: validation.errorCode,
        },
        { status: validation.errorCode === 'DUPLICATE_HOSTNAME' ? 409 : 400 }
      );
    }

    const liveAvailability = await checkSubdomainAvailability({
      slug: typeof body.slug === 'string' && body.slug.trim() ? body.slug : name,
      rootDomain: requestedRoot,
      service: effectiveService,
      accountMode,
      existingHostnames: activeHostnames,
      recycledHostnames,
    });

    if (!liveAvailability.canProceed) {
      const statusCode =
        liveAvailability.status === 'warning'
          ? 503
          : liveAvailability.status === 'taken'
            ? 409
            : 400;
      return NextResponse.json(
        {
          error: liveAvailability.message,
          code: liveAvailability.reasonCode,
          suggestions: liveAvailability.suggestions,
        },
        { status: statusCode }
      );
    }

    const availabilityWarning =
      liveAvailability.status === 'warning' ? liveAvailability.message : null;

    const nowIso = new Date().toISOString();
    const siteId = `site_${effectiveService}_${crypto.randomUUID().slice(0, 8)}`;
    const tokenSuffix = crypto.randomBytes(2).toString('hex');
    const seoDesc =
      typeof body.seoDescription === 'string' && body.seoDescription.trim().length > 0
        ? body.seoDescription.trim().slice(0, 220)
        : `${name} — Diterbitkan melalui ekosistem vz.gay di ${validation.hostname}.`;

    const ownerEmail =
      actor.verifiedByAuth0 && actor.email
        ? actor.email
        : typeof body.ownerEmail === 'string' && body.ownerEmail.includes('@')
          ? body.ownerEmail.trim().toLowerCase().slice(0, 120)
          : actor.email || 'owner@vz.gay';

    const initialStatus = body.initialStatus === 'draft' ? 'draft' : 'published';

    const creationMode: SiteCreationMode =
      body.creationMode === 'scratch_blocks' ||
      body.creationMode === 'scratch_code' ||
      body.creationMode === 'template'
        ? body.creationMode
        : typeof body.templateId === 'string' && body.templateId.trim().length > 0
          ? 'template'
          : 'template';

    const isScratchMode =
      creationMode === 'scratch_blocks' || creationMode === 'scratch_code';

    // Strictly resolve starter template ONLY within effectiveService (rejects cross-service template IDs)
    const requestedTemplateId =
      !isScratchMode && typeof body.templateId === 'string'
        ? body.templateId.trim().slice(0, 64)
        : undefined;
    const starterTemplate = isScratchMode
      ? null
      : findTemplateForService(effectiveService, requestedTemplateId);

    const showSiteHeader =
      typeof body.showSiteHeader === 'boolean'
        ? body.showSiteHeader
        : creationMode !== 'scratch_code';
    const showSiteFooter =
      typeof body.showSiteFooter === 'boolean'
        ? body.showSiteFooter
        : creationMode !== 'scratch_code';

    const newSite: SiteProject = {
      id: siteId,
      name,
      service: effectiveService,
      accountMode,
      slug: validation.normalizedSlug,
      rootDomain: requestedRoot,
      hostname: validation.hostname,
      status: initialStatus,
      ownerEmail,
      seoTitle: `${name} · ${validation.hostname}`,
      seoDescription: seoDesc,
      creationMode,
      templateId: starterTemplate?.id,
      blogLimitConfig:
        effectiveService === 'blog'
          ? {
              mode: 'unlimited_fair_use',
              dailyFairUseLimit: DEFAULT_BLOG_DAILY_FAIR_USE_LIMIT,
              maxTotalPosts: DEFAULT_BLOG_FIXED_CAP_FALLBACK,
            }
          : undefined,
      builderSettings:
        effectiveService === 'builder'
          ? starterTemplate && starterTemplate.service === 'builder'
            ? { ...starterTemplate.defaultSettings }
            : { ...DEFAULT_BUILDER_SETTINGS }
          : undefined,
      businessSettings:
        effectiveService === 'business'
          ? starterTemplate && starterTemplate.service === 'business'
            ? { ...starterTemplate.defaultSettings }
            : { ...DEFAULT_BUSINESS_SETTINGS }
          : undefined,
      blogSettings:
        effectiveService === 'blog'
          ? starterTemplate && starterTemplate.service === 'blog'
            ? { ...starterTemplate.defaultSettings }
            : { ...DEFAULT_BLOG_SETTINGS }
          : undefined,
      advancedDesign: {
        ...DEFAULT_ADVANCED_DESIGN,
        showSiteHeader,
        showSiteFooter,
      },
      customCode:
        creationMode === 'scratch_code'
          ? {
              ...DEFAULT_CUSTOM_CODE,
              enabled: true,
              fullPageMode: true,
            }
          : { ...DEFAULT_CUSTOM_CODE },
      theme: starterTemplate
        ? { ...starterTemplate.theme }
        : {
            accentHex: effectiveService === 'business' ? '#0F766E' : '#2563EB',
            surfaceMode: 'light',
            fontStyle: 'modern',
            borderRadius: 'medium',
          },
      blocks: isScratchMode
        ? []
        : starterTemplate
          ? starterTemplate.buildBlocks(name, validation.hostname)
          : createDefaultBlocks(name, validation.hostname, effectiveService),
      posts:
        !isScratchMode && effectiveService === 'blog'
          ? [
              {
                id: `post_${crypto.randomUUID().slice(0, 8)}`,
                slug: 'selamat-datang',
                title: `Selamat Datang di ${name}`,
                excerpt: `Publikasi perdana di ${validation.hostname} yang terhubung dengan Go-Blog dan auto-posting Cloudflare Cron.`,
                content: `## Halo dari ${validation.hostname}\n\nBlog ini baru saja dibuat di platform **Go-Blog (go-blog.vz.gay)** dengan subdomain otomatis \`${validation.hostname}\`.\n\nAnda dapat menulis artikel baru atau menjadwalkan auto-posting di menu **Auto-Posting & Cron**.`,
                authorName: ownerEmail.split('@')[0] || 'author',
                tags: ['perdana', 'go-blog'],
                status: 'published',
                publishedAt: nowIso,
                scheduledAt: null,
                source: 'manual',
                updatedAt: nowIso,
              },
            ]
          : [],
      products:
        !isScratchMode && effectiveService === 'business'
          ? [
              {
                id: `prod_${crypto.randomUUID().slice(0, 8)}`,
                sku: 'ITEM-001',
                name: `Paket Perdana ${name}`,
                category: 'Produk Unggulan',
                priceIdr: 75000,
                stock: 20,
                summary: `Produk pertama di etalase ${validation.hostname} siap dipesan dengan dukungan QRIS.`,
                checkoutUrl: `https://${validation.hostname}/#checkout`,
                qrisNote: 'QRIS Dinamis · VZ Business SaaS',
                status: 'active',
                featured: true,
                publishedAt: nowIso,
              },
            ]
          : [],
      webhookEnabled: true,
      webhookTokenPreview: `vzb_live_***${tokenSuffix}`,
      rssEnabled: effectiveService !== 'business',
      monthlyViews: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
      publishedAt: initialStatus === 'published' ? nowIso : null,
      deletedAt: null,
      purgeAt: null,
      deletedBy: null,
    };

    const edgeSync = await syncSiteToCloudflareEdge(newSite);
    if (edgeSync.cloudRequired && !edgeSync.persisted) {
      return NextResponse.json(
        {
          error:
            'Gagal menyimpan situs baru ke database cloud (Cloudflare D1 & KV). Silakan coba lagi.',
        },
        { status: 503 }
      );
    }

    store.sites.unshift(newSite);
    const consentEmail = normalizeConsentEmail(ownerEmail);
    const consentRecord = isValidConsentEmail(consentEmail)
      ? {
          email: consentEmail,
          legalVersion: CURRENT_LEGAL_VERSION,
          acceptedTerms: true,
          acceptedPrivacy: true,
          acceptedAt: nowIso,
          source: 'create_site' as const,
        }
      : null;

    if (consentRecord) {
      store.legalConsents = upsertLegalConsentRecord(store.legalConsents, consentRecord);
    }

    const createdLog = createSiteAuditLogEntry({
      siteId: newSite.id,
      siteHostname: newSite.hostname,
      siteName: newSite.name,
      actionType: initialStatus === 'published' ? 'site_published' : 'site_created',
      actionLabel: initialStatus === 'published' ? 'Site Published' : 'Site Created',
      actorEmail: ownerEmail,
      trigger: 'dashboard',
      message:
        initialStatus === 'published'
          ? `Situs baru "${newSite.name}" dibuat dan dipublikasikan ke https://${newSite.hostname}.`
          : `Draf situs baru "${newSite.name}" (${newSite.hostname}) dibuat.`,
      executedAt: nowIso,
    });
    store.logs = appendAuditLogs(store.logs, [createdLog]);

    writeWorkspaceStore(store);
    await Promise.all([
      saveAuditLogToCloudflareEdge(createdLog),
      consentRecord ? saveLegalConsentToCloudflareEdge(consentRecord) : Promise.resolve(),
    ]);

    return NextResponse.json(
      {
        site: newSite,
        auditLogs: [createdLog],
        legalConsent: consentRecord,
        availabilityWarning,
        edgeSync,
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json({ error: 'Payload JSON tidak valid.' }, { status: 400 });
  }
}
