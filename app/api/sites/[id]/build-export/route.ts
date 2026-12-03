import { NextRequest, NextResponse } from 'next/server';
import { resolveRequestActor } from '@/lib/auth0ServerAuth';
import {
  buildExportEntriesForMode,
  type CodeStudioExportMode,
} from '@/lib/codeStudioTransfer';
import { hydrateWorkspaceStoreFromEdge } from '@/lib/serverStore';
import { DEFAULT_CUSTOM_CODE, sanitizeCustomCode } from '@/lib/templates';
import type { SiteProject } from '@/lib/types';
import { createZipArchive } from '@/lib/zipCodec';

const ALLOWED_MODES = new Set<CodeStudioExportMode>([
  'raw_tree',
  'static_dist',
  'server_dist_only',
  'combined_src_dist',
]);

function canActorBuildExportSite(
  site: SiteProject,
  actor: Awaited<ReturnType<typeof resolveRequestActor>>
): boolean {
  if (!actor.authenticated || !actor.email) return false;
  const actorEmail = actor.email.trim().toLowerCase();
  if (actor.isLocalPreviewFallback || site.ownerEmail.trim().toLowerCase() === actorEmail) {
    return true;
  }
  const collab = site.collabShare?.collaborators?.find(
    (c) => c.email.trim().toLowerCase() === actorEmail
  );
  return Boolean(collab && (collab.role === 'editor' || collab.role === 'owner'));
}

/**
 * Isolated Server-Side Site Build & ZIP Export API.
 * Strictly builds ONLY the requested tenant's site (`site.id`) — never builder internals
 * or other users' sites.
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const startedAt = Date.now();
  try {
    const { id } = await context.params;
    const actor = await resolveRequestActor(req);
    if (!actor.authenticated || !actor.email) {
      return NextResponse.json(
        { error: 'Autentikasi akun SSO diperlukan untuk menjalankan server build ekspor situs.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const store = await hydrateWorkspaceStoreFromEdge();
    const site = store.sites.find((s) => s.id === id && !s.deletedAt);
    if (!site) {
      return NextResponse.json({ error: 'Situs tidak ditemukan.' }, { status: 404 });
    }

    if (!canActorBuildExportSite(site, actor)) {
      return NextResponse.json(
        { error: 'Akses ditolak. Hanya pemilik atau editor situs yang dapat mengunduh build situs ini.' },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as {
      mode?: CodeStudioExportMode;
      minify?: boolean;
      siteSnapshot?: SiteProject;
    };

    const mode: CodeStudioExportMode =
      body.mode && ALLOWED_MODES.has(body.mode) ? body.mode : 'combined_src_dist';
    const minify = body.minify !== false;

    // Allow compiling the user's latest unsaved editor draft ONLY for the verified site ID
    const effectiveSite: SiteProject =
      body.siteSnapshot && body.siteSnapshot.id === site.id
        ? {
            ...site,
            name: typeof body.siteSnapshot.name === 'string' ? body.siteSnapshot.name : site.name,
            seoTitle:
              typeof body.siteSnapshot.seoTitle === 'string'
                ? body.siteSnapshot.seoTitle
                : site.seoTitle,
            seoDescription:
              typeof body.siteSnapshot.seoDescription === 'string'
                ? body.siteSnapshot.seoDescription
                : site.seoDescription,
            seoConfig: body.siteSnapshot.seoConfig ?? site.seoConfig,
            theme: body.siteSnapshot.theme ?? site.theme,
            advancedDesign: body.siteSnapshot.advancedDesign ?? site.advancedDesign,
            customCode: body.siteSnapshot.customCode
              ? sanitizeCustomCode(
                  body.siteSnapshot.customCode,
                  site.customCode ?? DEFAULT_CUSTOM_CODE
                )
              : site.customCode,
            blocks: Array.isArray(body.siteSnapshot.blocks) ? body.siteSnapshot.blocks : site.blocks,
            pages: Array.isArray(body.siteSnapshot.pages) ? body.siteSnapshot.pages : site.pages,
            posts: Array.isArray(body.siteSnapshot.posts) ? body.siteSnapshot.posts : site.posts,
            products: Array.isArray(body.siteSnapshot.products)
              ? body.siteSnapshot.products
              : site.products,
            // Enforce immutable server ownership & tenant identity
            id: site.id,
            hostname: site.hostname,
            service: site.service,
            ownerEmail: site.ownerEmail,
          }
        : site;

    // Only include media metadata belonging to THIS site
    const siteMedia = (store.media ?? []).filter((m) => !m.deletedAt && m.siteId === site.id);

    const bundle = buildExportEntriesForMode(effectiveSite, siteMedia, mode, {
      minify,
      builtOnServer: true,
      generatedAtIso: new Date().toISOString(),
    });

    const zipBytes = await createZipArchive(bundle.entries);
    const buildMs = Math.max(1, Date.now() - startedAt);
    const bodyArray = new Uint8Array(zipBytes.byteLength);
    bodyArray.set(zipBytes);

    return new NextResponse(bodyArray, {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${bundle.filename}"`,
        'Cache-Control': 'no-store',
        'X-VZ-Build-Isolated': 'true',
        'X-VZ-Build-Site-Id': site.id,
        'X-VZ-Build-Mode': mode,
        'X-VZ-Build-Ms': String(buildMs),
        'X-VZ-Build-Files': String(bundle.totalFiles),
        'X-VZ-Build-Bytes': String(zipBytes.byteLength),
      },
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Terjadi kesalahan saat merakit build server.';
    return NextResponse.json(
      {
        error: detail,
        hint: 'Jika terjadi batas CPU Workers (mis. error 1102/1182 pada paket Free), gunakan unduhan Browser ZIP atau upgrade ke Cloudflare Workers Paid (CPU time 30s–5 menit).',
      },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
