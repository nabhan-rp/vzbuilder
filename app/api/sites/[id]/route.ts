import { NextRequest, NextResponse } from 'next/server';
import {
  appendAuditLogs,
  createSiteAuditLogEntry,
  detectSiteMutationAuditEvents,
} from '@/lib/auditLog';
import { resolveRequestActor } from '@/lib/auth0ServerAuth';
import {
  canIdentityViewSite,
  matchesDualIdentityOwnership,
} from '@/lib/identityOwnership';
import { sanitizeAnalyticsConfig } from '@/lib/analyticsEngine';
import { getEffectiveCollabShareConfig } from '@/lib/collabEngine';
import { broadcastSiteMutationToRoom } from '@/lib/collabRoomHub';
import {
  DEFAULT_BLOG_DAILY_FAIR_USE_LIMIT,
  evaluateBlogPostQuota,
  validateSiteSubdomain,
} from '@/lib/domainRules';
import { buildSoftDeleteMetadata } from '@/lib/recycleBin';
import { sanitizeSiteSeoConfig } from '@/lib/seoEngine';
import {
  hydrateWorkspaceStoreFromEdge,
  listAllClaimedHostnames,
  reconcilePublicMediaMirrorsForSite,
  removeSiteFromCloudflareEdge,
  saveAuditLogToCloudflareEdge,
  syncSiteToCloudflareEdge,
  writeWorkspaceStore,
} from '@/lib/serverStore';
import { checkSubdomainAvailability } from '@/lib/subdomainChecker';
import { sanitizeSitePages } from '@/lib/sitePagesEngine';
import {
  DEFAULT_ADS_CONFIG,
  DEFAULT_ADVANCED_DESIGN,
  DEFAULT_CUSTOM_CODE,
  findTemplateForService,
  resolveBlogSettings,
  resolveBuilderSettings,
  resolveBusinessSettings,
  sanitizeAdsConfig,
  sanitizeAdvancedDesign,
  sanitizeBlogSettings,
  sanitizeBuilderSettings,
  sanitizeBusinessSettings,
  sanitizeCustomCode,
} from '@/lib/templates';
import type { SiteProject, WildcardRootDomain } from '@/lib/types';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const store = await hydrateWorkspaceStoreFromEdge();
  const site = store.sites.find((s) => s.id === id);
  if (!site) {
    return NextResponse.json({ error: 'Situs tidak ditemukan.' }, { status: 404 });
  }

  const actor = await resolveRequestActor(req);
  const isOwner =
    actor.authenticated &&
    (actor.isLocalPreviewFallback ||
      matchesDualIdentityOwnership(
        { ownerSub: site.ownerSub, ownerEmail: site.ownerEmail },
        actor.identity
      ));
  const isCollaborator =
    actor.authenticated && !isOwner && canIdentityViewSite(site, actor.identity);

  if (site.status !== 'published' || site.deletedAt) {
    if (!actor.authenticated) {
      return NextResponse.json(
        { error: 'Autentikasi akun SSO diperlukan untuk melihat situs draf.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      );
    }
    if (!isOwner && !isCollaborator) {
      return NextResponse.json(
        { error: 'Akses ditolak. Situs ini bersifat privat.' },
        { status: 403, headers: { 'Cache-Control': 'no-store' } }
      );
    }
  }

  if (isOwner || isCollaborator) {
    return NextResponse.json({ site }, { headers: { 'Cache-Control': 'no-store' } });
  }

  const publicSite = {
    ...site,
    ownerEmail: '',
    webhookTokenPreview: '',
    collabShare: undefined,
    ownershipTransfer: undefined,
    posts: site.posts.filter((p) => p.status === 'published'),
    products: site.products.filter((p) => p.status === 'active'),
  };
  return NextResponse.json({ site: publicSite }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const store = await hydrateWorkspaceStoreFromEdge();
    const index = store.sites.findIndex((s) => s.id === id && !s.deletedAt);
    if (index === -1) {
      return NextResponse.json({ error: 'Situs tidak ditemukan.' }, { status: 404 });
    }

    const current = store.sites[index];
    const actor = await resolveRequestActor(req);
    if (!actor.authenticated || !actor.email) {
      return NextResponse.json(
        { error: 'Autentikasi akun SSO diperlukan untuk menyimpan perubahan situs.' },
        { status: 401 }
      );
    }
    const isOwner =
      matchesDualIdentityOwnership(
        { ownerSub: current.ownerSub, ownerEmail: current.ownerEmail },
        actor.identity
      ) || actor.isLocalPreviewFallback;
    if (!isOwner) {
      return NextResponse.json(
        { error: 'Akses ditolak. Hanya pemilik situs yang dapat mengubah pengaturan utama situs ini.' },
        { status: 403 }
      );
    }

    const patch = (await req.json()) as Partial<SiteProject>;
    const nowIso = new Date().toISOString();

    let nextSlug = current.slug;
    let nextRoot: WildcardRootDomain = current.rootDomain;
    let nextHostname = current.hostname;
    let availabilityWarning: string | null = null;

    if (
      (typeof patch.slug === 'string' && patch.slug !== current.slug) ||
      (typeof patch.rootDomain === 'string' && patch.rootDomain !== current.rootDomain)
    ) {
      const targetRoot = (patch.rootDomain ?? current.rootDomain) as WildcardRootDomain;
      const targetSlug = patch.slug ?? current.slug;
      const { activeHostnames, recycledHostnames } = await listAllClaimedHostnames(current.id);
      const allClaimed = [...activeHostnames, ...recycledHostnames];

      const validation = validateSiteSubdomain({
        slug: targetSlug,
        rootDomain: targetRoot,
        service: current.service,
        accountMode: current.accountMode,
        existingHostnames: allClaimed,
        excludeHostname: current.hostname,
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
        slug: targetSlug,
        rootDomain: targetRoot,
        service: current.service,
        accountMode: current.accountMode,
        existingHostnames: activeHostnames,
        recycledHostnames,
        excludeHostname: current.hostname,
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

      if (liveAvailability.status === 'warning') {
        availabilityWarning = liveAvailability.message;
      }

      nextSlug = validation.normalizedSlug;
      nextRoot = targetRoot;
      nextHostname = validation.hostname;
    }

    const nextBlogLimitConfig = patch.blogLimitConfig
      ? {
          mode:
            patch.blogLimitConfig.mode === 'fixed_cap'
              ? ('fixed_cap' as const)
              : ('unlimited_fair_use' as const),
          dailyFairUseLimit: Math.max(
            1,
            Math.min(
              100,
              Math.floor(
                Number(patch.blogLimitConfig.dailyFairUseLimit) ||
                  DEFAULT_BLOG_DAILY_FAIR_USE_LIMIT
              )
            )
          ),
          maxTotalPosts: Math.max(
            1,
            Math.min(10_000, Math.floor(Number(patch.blogLimitConfig.maxTotalPosts) || 50))
          ),
        }
      : current.blogLimitConfig;

    const nextPosts = Array.isArray(patch.posts) ? patch.posts : current.posts;

    // Enforce Go-Blog post limits (Unlimited + Fair-Use daily rate limit OR custom fixed cap)
    const quotaCheck = evaluateBlogPostQuota({
      site: { ...current, blogLimitConfig: nextBlogLimitConfig },
      nextPosts,
      nowIso,
    });
    if (!quotaCheck.allowed) {
      return NextResponse.json(
        { error: quotaCheck.errorMessage ?? 'Batas posting Go-Blog tercapai.' },
        { status: 429 }
      );
    }

    const nextStatus =
      patch.status === 'published' || patch.status === 'draft'
        ? patch.status
        : current.status;

    const nextCreationMode =
      patch.creationMode === 'scratch_blocks' ||
      patch.creationMode === 'scratch_code' ||
      patch.creationMode === 'template'
        ? patch.creationMode
        : current.creationMode;

    // Strictly prevent cross-service templateId assignment via API,
    // while allowing explicit template detachment (null / '' / scratch modes).
    const wantsDetachTemplate =
      nextCreationMode === 'scratch_blocks' ||
      nextCreationMode === 'scratch_code' ||
      patch.templateId === null ||
      patch.templateId === '';
    const nextTemplateId = wantsDetachTemplate
      ? undefined
      : typeof patch.templateId === 'string'
        ? findTemplateForService(current.service, patch.templateId)?.id ?? current.templateId
        : current.templateId;

    // Strictly isolate per-service template settings (zero cross-service mixing)
    const nextBuilderSettings =
      current.service === 'builder'
        ? patch.builderSettings
          ? sanitizeBuilderSettings(patch.builderSettings, resolveBuilderSettings(current))
          : current.builderSettings
        : undefined;

    const nextBusinessSettings =
      current.service === 'business'
        ? patch.businessSettings
          ? sanitizeBusinessSettings(patch.businessSettings, resolveBusinessSettings(current))
          : current.businessSettings
        : undefined;

    const nextBlogSettings =
      current.service === 'blog'
        ? patch.blogSettings
          ? sanitizeBlogSettings(patch.blogSettings, resolveBlogSettings(current))
          : current.blogSettings
        : undefined;

    const updated: SiteProject = {
      ...current,
      name:
        typeof patch.name === 'string' && patch.name.trim().length >= 2
          ? patch.name.trim().slice(0, 80)
          : current.name,
      slug: nextSlug,
      rootDomain: nextRoot,
      hostname: nextHostname,
      status: nextStatus,
      seoTitle:
        typeof patch.seoTitle === 'string' ? patch.seoTitle.slice(0, 140) : current.seoTitle,
      seoDescription:
        typeof patch.seoDescription === 'string'
          ? patch.seoDescription.slice(0, 260)
          : current.seoDescription,
      seoConfig: patch.seoConfig
        ? sanitizeSiteSeoConfig(patch.seoConfig, current.seoConfig)
        : current.seoConfig,
      shortUrl:
        typeof patch.shortUrl === 'string' ? patch.shortUrl.slice(0, 160) : current.shortUrl,
      creationMode: nextCreationMode,
      templateId: nextTemplateId,
      blogLimitConfig: nextBlogLimitConfig,
      builderSettings: nextBuilderSettings,
      businessSettings: nextBusinessSettings,
      blogSettings: nextBlogSettings,
      advancedDesign: patch.advancedDesign
        ? sanitizeAdvancedDesign(
            patch.advancedDesign,
            current.advancedDesign ?? DEFAULT_ADVANCED_DESIGN
          )
        : current.advancedDesign,
      customCode: patch.customCode
        ? sanitizeCustomCode(
            patch.customCode,
            current.customCode ?? DEFAULT_CUSTOM_CODE
          )
        : current.customCode,
      analyticsConfig: patch.analyticsConfig
        ? sanitizeAnalyticsConfig({
            ...(current.analyticsConfig ?? {}),
            ...patch.analyticsConfig,
          })
        : current.analyticsConfig,
      adsConfig: patch.adsConfig
        ? sanitizeAdsConfig(patch.adsConfig, current.adsConfig ?? DEFAULT_ADS_CONFIG)
        : current.adsConfig,
      theme: patch.theme ? { ...current.theme, ...patch.theme } : current.theme,
      blocks: Array.isArray(patch.blocks) ? patch.blocks : current.blocks,
      pages: Array.isArray(patch.pages) ? sanitizeSitePages(patch.pages) : current.pages,
      posts: nextPosts,
      products: Array.isArray(patch.products) ? patch.products : current.products,
      webhookEnabled:
        typeof patch.webhookEnabled === 'boolean'
          ? patch.webhookEnabled
          : current.webhookEnabled,
      rssEnabled:
        typeof patch.rssEnabled === 'boolean' ? patch.rssEnabled : current.rssEnabled,
      collabShare: (() => {
        const base = getEffectiveCollabShareConfig(current, nowIso);
        const incoming = patch.collabShare;
        return {
          ...base,
          shareEnabled:
            typeof incoming?.shareEnabled === 'boolean'
              ? incoming.shareEnabled
              : base.shareEnabled,
          publicAccessMode:
            incoming?.publicAccessMode === 'edit' || incoming?.publicAccessMode === 'view'
              ? incoming.publicAccessMode
              : base.publicAccessMode,
          collaborators: Array.isArray(incoming?.collaborators)
            ? incoming.collaborators
            : base.collaborators,
          collabVersion: base.collabVersion + 1,
          updatedAt: nowIso,
        };
      })(),
      updatedAt: nowIso,
      publishedAt:
        nextStatus === 'published' ? current.publishedAt ?? nowIso : current.publishedAt,
    };

    const edgeSync = await syncSiteToCloudflareEdge(updated, current.hostname);
    if (edgeSync.cloudRequired && !edgeSync.persisted) {
      return NextResponse.json(
        {
          error:
            'Gagal menyinkronkan perubahan situs ke database cloud (Cloudflare D1 & KV). Coba simpan ulang beberapa saat lagi.',
        },
        { status: 503 }
      );
    }

    store.sites[index] = updated;
    // Sync hostname across related autopost jobs if renamed
    if (nextHostname !== current.hostname) {
      store.jobs = store.jobs.map((j) =>
        j.siteId === id ? { ...j, siteHostname: nextHostname } : j
      );
    }

    const newAuditLogs = detectSiteMutationAuditEvents(current, updated, actor.email, nowIso);
    store.logs = appendAuditLogs(store.logs, newAuditLogs);

    writeWorkspaceStore(store);
    await reconcilePublicMediaMirrorsForSite(updated, store.sites, current).catch(() => {});
    if (newAuditLogs.length > 0) {
      await Promise.all(newAuditLogs.map((entry) => saveAuditLogToCloudflareEdge(entry)));
    }
    const clientIdHeader = req.headers.get('x-vz-collab-client') ?? 'studio-save';
    const clientNameHeader = req.headers.get('x-vz-collab-name') ?? actor.name ?? 'Studio Editor';
    broadcastSiteMutationToRoom({
      siteId: id,
      site: updated,
      actorClientId: clientIdHeader,
      actorName: clientNameHeader,
    });
    return NextResponse.json({
      site: updated,
      auditLogs: newAuditLogs,
      availabilityWarning,
      edgeSync,
    });
  } catch {
    return NextResponse.json({ error: 'Gagal memperbarui situs.' }, { status: 400 });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await resolveRequestActor(req);
  if (!actor.authenticated || !actor.email) {
    return NextResponse.json(
      { error: 'Autentikasi akun SSO diperlukan untuk menghapus situs.' },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  const permanent = req.nextUrl.searchParams.get('permanent') === 'true';
  const store = await hydrateWorkspaceStoreFromEdge();
  const index = store.sites.findIndex((s) => s.id === id);
  if (index === -1) {
    return NextResponse.json({ error: 'Situs tidak ditemukan.' }, { status: 404 });
  }

  const target = store.sites[index];
  const isOwner =
    matchesDualIdentityOwnership(
      { ownerSub: target.ownerSub, ownerEmail: target.ownerEmail },
      actor.identity
    ) || actor.isLocalPreviewFallback;
  if (!isOwner) {
    return NextResponse.json(
      { error: 'Akses ditolak. Hanya pemilik situs yang dapat menghapus situs ini.' },
      { status: 403 }
    );
  }

  if (permanent) {
    store.sites = store.sites.filter((s) => s.id !== id);
    store.jobs = store.jobs.filter((j) => j.siteId !== id);
    writeWorkspaceStore(store);
    const edgeRemoved = await removeSiteFromCloudflareEdge(target);
    await reconcilePublicMediaMirrorsForSite(
      { ...target, status: 'draft', deletedAt: new Date().toISOString() },
      store.sites,
      target
    ).catch(() => {});
    return NextResponse.json({ deleted: true, permanent: true, id, edgeRemoved });
  }

  // Default: Soft-delete to 14-day Recycle Bin (unpublishes live KV route while holding subdomain claim)
  const softDelete = buildSoftDeleteMetadata(actor.email);
  const trashedSite: SiteProject = {
    ...target,
    status: 'draft',
    ...softDelete,
    updatedAt: softDelete.deletedAt,
  };
  const edgeSync = await syncSiteToCloudflareEdge(trashedSite);
  if (edgeSync.cloudRequired && !edgeSync.persisted) {
    return NextResponse.json(
      { error: 'Gagal memindahkan situs ke Recycle Bin di database cloud (D1/KV).' },
      { status: 503 }
    );
  }

  store.sites[index] = trashedSite;
  const deleteLog = createSiteAuditLogEntry({
    siteId: target.id,
    siteHostname: target.hostname,
    siteName: target.name,
    actionType: 'site_deleted',
    actionLabel: 'Site Deleted',
    actorEmail: actor.email,
    trigger: 'dashboard',
    message: `Situs "${target.name}" (${target.hostname}) dipindahkan ke Recycle Bin (14 hari).`,
    executedAt: softDelete.deletedAt,
  });
  store.logs = appendAuditLogs(store.logs, [deleteLog]);
  writeWorkspaceStore(store);
  await reconcilePublicMediaMirrorsForSite(trashedSite, store.sites, target).catch(() => {});
  await saveAuditLogToCloudflareEdge(deleteLog);

  return NextResponse.json({
    deleted: true,
    permanent: false,
    movedToTrash: true,
    id,
    site: trashedSite,
    auditLogs: [deleteLog],
    edgeSync,
  });
}
