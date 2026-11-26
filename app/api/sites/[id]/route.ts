import { NextRequest, NextResponse } from 'next/server';
import { validateSiteSubdomain } from '@/lib/domainRules';
import { readWorkspaceStore, writeWorkspaceStore } from '@/lib/serverStore';
import type { SiteProject, WildcardRootDomain } from '@/lib/types';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const store = readWorkspaceStore();
  const site = store.sites.find((s) => s.id === id);
  if (!site) {
    return NextResponse.json({ error: 'Situs tidak ditemukan.' }, { status: 404 });
  }
  return NextResponse.json({ site }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const store = readWorkspaceStore();
    const index = store.sites.findIndex((s) => s.id === id);
    if (index === -1) {
      return NextResponse.json({ error: 'Situs tidak ditemukan.' }, { status: 404 });
    }

    const current = store.sites[index];
    const patch = (await req.json()) as Partial<SiteProject>;
    const nowIso = new Date().toISOString();

    let nextSlug = current.slug;
    let nextRoot: WildcardRootDomain = current.rootDomain;
    let nextHostname = current.hostname;

    if (
      (typeof patch.slug === 'string' && patch.slug !== current.slug) ||
      (typeof patch.rootDomain === 'string' && patch.rootDomain !== current.rootDomain)
    ) {
      const targetRoot = (patch.rootDomain ?? current.rootDomain) as WildcardRootDomain;
      const targetSlug = patch.slug ?? current.slug;
      const validation = validateSiteSubdomain({
        slug: targetSlug,
        rootDomain: targetRoot,
        service: current.service,
        accountMode: current.accountMode,
        existingHostnames: store.sites.map((s) => s.hostname),
        excludeHostname: current.hostname,
      });

      if (!validation.valid) {
        return NextResponse.json(
          { error: validation.errorMessage ?? 'Subdomain tidak valid.' },
          { status: 400 }
        );
      }

      nextSlug = validation.normalizedSlug;
      nextRoot = targetRoot;
      nextHostname = validation.hostname;
    }

    const nextStatus =
      patch.status === 'published' || patch.status === 'draft'
        ? patch.status
        : current.status;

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
      theme: patch.theme ? { ...current.theme, ...patch.theme } : current.theme,
      blocks: Array.isArray(patch.blocks) ? patch.blocks : current.blocks,
      posts: Array.isArray(patch.posts) ? patch.posts : current.posts,
      products: Array.isArray(patch.products) ? patch.products : current.products,
      webhookEnabled:
        typeof patch.webhookEnabled === 'boolean'
          ? patch.webhookEnabled
          : current.webhookEnabled,
      rssEnabled:
        typeof patch.rssEnabled === 'boolean' ? patch.rssEnabled : current.rssEnabled,
      updatedAt: nowIso,
      publishedAt:
        nextStatus === 'published' ? current.publishedAt ?? nowIso : current.publishedAt,
    };

    store.sites[index] = updated;
    // Sync hostname across related autopost jobs if renamed
    if (nextHostname !== current.hostname) {
      store.jobs = store.jobs.map((j) =>
        j.siteId === id ? { ...j, siteHostname: nextHostname } : j
      );
    }

    writeWorkspaceStore(store);
    return NextResponse.json({ site: updated });
  } catch {
    return NextResponse.json({ error: 'Gagal memperbarui situs.' }, { status: 400 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const store = readWorkspaceStore();
  const exists = store.sites.some((s) => s.id === id);
  if (!exists) {
    return NextResponse.json({ error: 'Situs tidak ditemukan.' }, { status: 404 });
  }
  store.sites = store.sites.filter((s) => s.id !== id);
  store.jobs = store.jobs.filter((j) => j.siteId !== id);
  writeWorkspaceStore(store);
  return NextResponse.json({ deleted: true, id });
}
