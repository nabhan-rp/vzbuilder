import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  createCustomDomainRecord,
  validateCustomDomainInput,
  verifyCustomDomainViaDoH,
} from '@/lib/customDomains';
import { readWorkspaceStore, writeWorkspaceStore } from '@/lib/serverStore';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await req.json()) as { hostname?: string };
    const store = readWorkspaceStore();
    const index = store.sites.findIndex((s) => s.id === id);
    if (index === -1) {
      return NextResponse.json({ error: 'Situs tidak ditemukan.' }, { status: 404 });
    }

    const site = store.sites[index];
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
      randomBytes(12).toString('hex')
    );
    const updatedSite = {
      ...site,
      customDomains: [...currentDomains, record],
      updatedAt: new Date().toISOString(),
    };

    store.sites[index] = updatedSite;
    writeWorkspaceStore(store);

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
    const { id } = await context.params;
    const body = (await req.json()) as {
      domainId?: string;
      action?: 'verify' | 'set_primary';
    };
    const store = readWorkspaceStore();
    const index = store.sites.findIndex((s) => s.id === id);
    if (index === -1) {
      return NextResponse.json({ error: 'Situs tidak ditemukan.' }, { status: 404 });
    }

    const site = store.sites[index];
    const currentDomains = site.customDomains ?? [];
    const target = currentDomains.find((d) => d.id === body.domainId);
    if (!target) {
      return NextResponse.json(
        { error: 'Custom domain tidak ditemukan pada situs ini.' },
        { status: 404 }
      );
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
      return NextResponse.json({ site: updatedSite });
    }

    // Default action: live Cloudflare DNS-over-HTTPS verification
    const verification = await verifyCustomDomainViaDoH(target);
    const nowIso = new Date().toISOString();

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

    return NextResponse.json({
      verification,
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
  const { id } = await context.params;
  const domainId = req.nextUrl.searchParams.get('domainId')?.trim();
  if (!domainId) {
    return NextResponse.json({ error: 'Parameter domainId wajib diisi.' }, { status: 400 });
  }

  const store = readWorkspaceStore();
  const index = store.sites.findIndex((s) => s.id === id);
  if (index === -1) {
    return NextResponse.json({ error: 'Situs tidak ditemukan.' }, { status: 404 });
  }

  const site = store.sites[index];
  const currentDomains = site.customDomains ?? [];
  if (!currentDomains.some((d) => d.id === domainId)) {
    return NextResponse.json({ error: 'Domain tidak ditemukan.' }, { status: 404 });
  }

  const updatedSite = {
    ...site,
    customDomains: currentDomains.filter((d) => d.id !== domainId),
    updatedAt: new Date().toISOString(),
  };
  store.sites[index] = updatedSite;
  writeWorkspaceStore(store);

  return NextResponse.json({ deleted: true, domainId, site: updatedSite });
}
