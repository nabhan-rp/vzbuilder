import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { resolveRequestActor } from '@/lib/auth0ServerAuth';
import {
  createCustomDomainRecord,
  deleteCloudflareCustomHostname,
  provisionOrSyncCloudflareCustomHostname,
  resolveZoneIdForCnameTarget,
  sanitizeCustomCnameTarget,
  validateCustomDomainInput,
  verifyCustomDomainViaDoH,
} from '@/lib/customDomains';
import {
  getCloudflareBindings,
  hydrateWorkspaceStoreFromEdge,
  syncSiteToCloudflareEdge,
  writeWorkspaceStore,
} from '@/lib/serverStore';
import { canActorEditSite } from '@/lib/tenantVisibility';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await resolveRequestActor(req);
    if (!actor.authenticated || !actor.email) {
      return NextResponse.json(
        { error: 'Autentikasi akun SSO diperlukan untuk mengelola custom domain.' },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    const body = (await req.json()) as {
      hostname?: string;
      cnameTarget?: string;
    };
    const store = await hydrateWorkspaceStoreFromEdge(actor.identity);
    const index = store.sites.findIndex((s) => s.id === id && !s.deletedAt);
    if (index === -1) {
      return NextResponse.json({ error: 'Situs tidak ditemukan.' }, { status: 404 });
    }

    const site = store.sites[index];
    if (!canActorEditSite(site, actor)) {
      return NextResponse.json(
        { error: 'Akses ditolak. Anda tidak memiliki izin mengedit custom domain situs ini.' },
        { status: 403 }
      );
    }

    const existingAllDomains = store.sites.flatMap((s) =>
      (s.customDomains ?? []).map((d) => d.hostname)
    );

    const validation = validateCustomDomainInput(
      String(body.hostname ?? ''),
      existingAllDomains
    );
    if (!validation.valid) {
      return NextResponse.json(
        { error: validation.errorMessage ?? 'Nama domain kustom tidak valid.' },
        { status: 400 }
      );
    }

    const currentDomains = site.customDomains ?? [];
    if (currentDomains.length >= 10) {
      return NextResponse.json(
        { error: 'Maksimal 10 custom domain / custom subdomain per situs.' },
        { status: 400 }
      );
    }

    const record = createCustomDomainRecord(
      validation.hostname,
      randomBytes(12).toString('hex'),
      false,
      sanitizeCustomCnameTarget(body.cnameTarget)
    );
    const updatedSite = {
      ...site,
      customDomains: [...currentDomains, record],
      updatedAt: new Date().toISOString(),
    };

    store.sites[index] = updatedSite;
    writeWorkspaceStore(store);
    await syncSiteToCloudflareEdge(updatedSite);

    return NextResponse.json({ domain: record, site: updatedSite }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: 'Gagal menambahkan custom domain.' },
      { status: 400 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await resolveRequestActor(req);
    if (!actor.authenticated || !actor.email) {
      return NextResponse.json(
        { error: 'Autentikasi akun SSO diperlukan untuk mengelola custom domain.' },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    const body = (await req.json()) as {
      domainId?: string;
      action?: 'verify' | 'set_primary' | 'set_cname_target';
      cnameTarget?: string;
    };
    const store = await hydrateWorkspaceStoreFromEdge(actor.identity);
    const index = store.sites.findIndex((s) => s.id === id && !s.deletedAt);
    if (index === -1) {
      return NextResponse.json({ error: 'Situs tidak ditemukan.' }, { status: 404 });
    }

    const site = store.sites[index];
    if (!canActorEditSite(site, actor)) {
      return NextResponse.json(
        { error: 'Akses ditolak. Anda tidak memiliki izin mengedit custom domain situs ini.' },
        { status: 403 }
      );
    }

    const currentDomains = site.customDomains ?? [];
    const target = currentDomains.find((d) => d.id === body.domainId);
    if (!target) {
      return NextResponse.json(
        { error: 'Custom domain tidak ditemukan pada situs ini.' },
        { status: 404 }
      );
    }

    if (body.action === 'set_cname_target') {
      const nextTarget = sanitizeCustomCnameTarget(body.cnameTarget);
      const oldZoneId =
        target.cloudflareZoneId || resolveZoneIdForCnameTarget(target.cnameTarget);
      const newZoneId = resolveZoneIdForCnameTarget(nextTarget);
      const zoneChanged = oldZoneId !== newZoneId;

      if (zoneChanged && (target.cloudflareCustomHostnameId || target.status === 'verified')) {
        await deleteCloudflareCustomHostname(target).catch(() => {});
      }

      const nextDomains = currentDomains.map((d) =>
        d.id === target.id
          ? {
              ...d,
              cnameTarget: nextTarget,
              ...(zoneChanged
                ? {
                    cloudflareCustomHostnameId: null,
                    cloudflareZoneId: null,
                    cloudflareHostnameStatus: null,
                    cloudflareSslStatus: null,
                    cloudflareSslError: null,
                  }
                : {}),
            }
          : d
      );
      const updatedSite = {
        ...site,
        customDomains: nextDomains,
        updatedAt: new Date().toISOString(),
      };
      store.sites[index] = updatedSite;
      writeWorkspaceStore(store);
      await syncSiteToCloudflareEdge(updatedSite);
      return NextResponse.json({
        domain: nextDomains.find((d) => d.id === target.id),
        site: updatedSite,
      });
    }

    if (body.action === 'set_primary') {
      if (target.status !== 'verified') {
        return NextResponse.json(
          { error: 'Verifikasi DNS domain terlebih dahulu sebelum dijadikan domain utama.' },
          { status: 400 }
        );
      }
      const nextDomains = currentDomains.map((d) => ({
        ...d,
        isPrimary: d.id === target.id,
      }));
      const updatedSite = {
        ...site,
        customDomains: nextDomains,
        updatedAt: new Date().toISOString(),
      };
      store.sites[index] = updatedSite;
      writeWorkspaceStore(store);
      await syncSiteToCloudflareEdge(updatedSite);
      return NextResponse.json({ site: updatedSite });
    }

    // Default action: live Cloudflare DNS-over-HTTPS verification
    const verification = await verifyCustomDomainViaDoH(target);
    const nowIso = new Date().toISOString();

    let cfSaasResult: Awaited<
      ReturnType<typeof provisionOrSyncCloudflareCustomHostname>
    > | null = null;

    if (verification.verified) {
      // Immediately write custom_domain:<hostname> -> <site.hostname> to TENANT_ROUTING_KV
      // before waiting for Cloudflare SSL status to reach 'active'
      try {
        const { kv } = await getCloudflareBindings();
        if (kv) {
          await kv.put(
            `custom_domain:${target.hostname.toLowerCase()}`,
            site.hostname.trim().toLowerCase()
          );
        }
      } catch {
        // non-fatal in preview environments
      }

      cfSaasResult = await provisionOrSyncCloudflareCustomHostname(target);
    }

    const nextDomains = currentDomains.map((d) =>
      d.id === target.id
        ? {
            ...d,
            status: verification.verified ? ('verified' as const) : ('pending' as const),
            txtVerified: verification.txtVerified,
            cnameVerified: verification.cnameVerified,
            lastCheckedAt: nowIso,
            lastError: verification.verified ? null : verification.message,
            dnsSnapshot: verification.dnsSnapshot,
            ...(cfSaasResult
              ? {
                  cloudflareCustomHostnameId: cfSaasResult.customHostnameId,
                  cloudflareZoneId: cfSaasResult.zoneId,
                  cloudflareHostnameStatus: cfSaasResult.hostnameStatus,
                  cloudflareSslStatus: cfSaasResult.sslStatus,
                  cloudflareSslError: cfSaasResult.sslError,
                }
              : {}),
          }
        : d
    );

    const updatedSite = {
      ...site,
      customDomains: nextDomains,
      updatedAt: nowIso,
    };
    store.sites[index] = updatedSite;
    writeWorkspaceStore(store);
    await syncSiteToCloudflareEdge(updatedSite);

    return NextResponse.json({
      verification,
      cloudflareSaas: cfSaasResult,
      domain: nextDomains.find((d) => d.id === target.id),
      site: updatedSite,
    });
  } catch {
    return NextResponse.json(
      { error: 'Gagal memverifikasi DNS custom domain.' },
      { status: 400 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await resolveRequestActor(req);
  if (!actor.authenticated || !actor.email) {
    return NextResponse.json(
      { error: 'Autentikasi akun SSO diperlukan untuk menghapus custom domain.' },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  const domainId = req.nextUrl.searchParams.get('domainId')?.trim();
  if (!domainId) {
    return NextResponse.json({ error: 'Parameter domainId wajib diisi.' }, { status: 400 });
  }

  const store = await hydrateWorkspaceStoreFromEdge(actor.identity);
  const index = store.sites.findIndex((s) => s.id === id && !s.deletedAt);
  if (index === -1) {
    return NextResponse.json({ error: 'Situs tidak ditemukan.' }, { status: 404 });
  }

  const site = store.sites[index];
  if (!canActorEditSite(site, actor)) {
    return NextResponse.json(
      { error: 'Akses ditolak. Anda tidak memiliki izin menghapus custom domain situs ini.' },
      { status: 403 }
    );
  }

  const currentDomains = site.customDomains ?? [];
  const removedDomain = currentDomains.find((d) => d.id === domainId);
  if (!removedDomain) {
    return NextResponse.json({ error: 'Domain tidak ditemukan.' }, { status: 404 });
  }

  // Automatically remove the custom hostname from Cloudflare for SaaS to free up the 100-domain quota
  const cfDeleteResult = await deleteCloudflareCustomHostname(removedDomain).catch(
    () => null
  );

  const updatedSite = {
    ...site,
    customDomains: currentDomains.filter((d) => d.id !== domainId),
    updatedAt: new Date().toISOString(),
  };
  store.sites[index] = updatedSite;
  writeWorkspaceStore(store);
  await syncSiteToCloudflareEdge(updatedSite);

  // Explicitly remove custom_domain:<hostname> from TENANT_ROUTING_KV
  try {
    const { kv } = await getCloudflareBindings();
    if (kv) {
      await kv.delete(`custom_domain:${removedDomain.hostname.toLowerCase()}`);
    }
  } catch {
    // non-fatal in preview environments
  }

  return NextResponse.json({
    deleted: true,
    domainId,
    cloudflareDeleted: cfDeleteResult?.deleted ?? false,
    site: updatedSite,
  });
}
