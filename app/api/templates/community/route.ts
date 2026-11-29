import { NextRequest, NextResponse } from 'next/server';
import { resolveRequestActor, verifyOwnerAuth0Request } from '@/lib/auth0ServerAuth';
import {
  buildSanitizedCommunityTemplateSubmission,
  validateCollaboratorSsoEmail,
} from '@/lib/collabEngine';
import { readWorkspaceStore, writeWorkspaceStore } from '@/lib/serverStore';
import { canActorEditSite } from '@/lib/tenantVisibility';
import type { ServiceType } from '@/lib/types';

export async function GET(req: NextRequest) {
  const serviceParam = req.nextUrl.searchParams.get('service') as ServiceType | null;
  const includeAll = req.nextUrl.searchParams.get('includeAll') === 'true';

  const store = readWorkspaceStore();
  let list = Array.isArray(store.communityTemplates) ? store.communityTemplates : [];

  if (includeAll) {
    // Only verified Owner SSO can list pending/rejected submissions for moderation
    const authCheck = await verifyOwnerAuth0Request(req);
    if (!authCheck.ok) {
      return NextResponse.json(
        { error: authCheck.error ?? 'Akses moderasi template ditolak.' },
        { status: authCheck.status }
      );
    }
  } else {
    list = list.filter((t) => t.status === 'approved');
  }

  if (serviceParam === 'builder' || serviceParam === 'business' || serviceParam === 'blog') {
    list = list.filter((t) => t.service === serviceParam);
  }

  return NextResponse.json(
    { templates: list },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: NextRequest) {
  try {
    const actor = await resolveRequestActor(req);
    if (!actor.authenticated || !actor.email) {
      return NextResponse.json(
        { error: 'Autentikasi akun SSO diperlukan untuk mengajukan template komunitas.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const body = (await req.json()) as Record<string, unknown>;
    const siteId = typeof body.siteId === 'string' ? body.siteId.trim() : '';
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const category = typeof body.category === 'string' ? body.category.trim() : '';
    const description =
      typeof body.description === 'string' ? body.description.trim() : '';
    const rawSubmittedEmail =
      typeof body.submittedByEmail === 'string' ? body.submittedByEmail.trim() : '';
    const submittedByName =
      typeof body.submittedByName === 'string' ? body.submittedByName.trim() : '';

    if (!siteId || name.length < 3) {
      return NextResponse.json(
        { error: 'Pilih situs dan masukkan nama template minimal 3 karakter.' },
        { status: 400 }
      );
    }

    // Bind submission identity strictly to verified SSO email (never allow spoofing another user)
    const effectiveEmail = actor.isLocalPreviewFallback
      ? rawSubmittedEmail || actor.email
      : actor.email;
    const emailCheck = validateCollaboratorSsoEmail(effectiveEmail);
    if (!emailCheck.valid) {
      return NextResponse.json(
        {
          error:
            emailCheck.errorMessage ??
            'Masukkan email login SSO pembuat template yang valid.',
        },
        { status: 400 }
      );
    }

    const store = readWorkspaceStore();
    const site = store.sites.find((s) => s.id === siteId && !s.deletedAt);
    if (!site) {
      return NextResponse.json({ error: 'Situs sumber tidak ditemukan.' }, { status: 404 });
    }
    if (!canActorEditSite(site, actor)) {
      return NextResponse.json(
        { error: 'Anda tidak memiliki izin mengajukan situs ini sebagai template komunitas.' },
        { status: 403 }
      );
    }

    const submission = buildSanitizedCommunityTemplateSubmission({
      site,
      name,
      category: category || 'Komunitas',
      description:
        description ||
        `Template komunitas untuk layanan ${site.service} yang diajukan dari ${site.hostname}.`,
      submittedByEmail: emailCheck.normalizedEmail,
      submittedByName: submittedByName || emailCheck.normalizedEmail.split('@')[0],
    });

    const currentList = Array.isArray(store.communityTemplates)
      ? store.communityTemplates
      : [];
    store.communityTemplates = [submission, ...currentList];
    writeWorkspaceStore(store);

    return NextResponse.json({
      template: submission,
      message:
        'Pengajuan template berhasil dikirim dan menunggu persetujuan Admin/Owner.',
    });
  } catch {
    return NextResponse.json(
      { error: 'Gagal mengajukan template komunitas.' },
      { status: 400 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const authCheck = await verifyOwnerAuth0Request(req);
  if (!authCheck.ok) {
    return NextResponse.json(
      { error: authCheck.error ?? 'Hanya Owner yang dapat menyetujui template komunitas.' },
      { status: authCheck.status }
    );
  }

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const templateId = typeof body.templateId === 'string' ? body.templateId.trim() : '';
    const decision: 'approved' | 'rejected' | null =
      body.status === 'approved'
        ? 'approved'
        : body.status === 'rejected'
          ? 'rejected'
          : null;
    const reviewNote =
      typeof body.reviewNote === 'string' ? body.reviewNote.trim().slice(0, 240) : '';

    if (!templateId || !decision) {
      return NextResponse.json(
        { error: 'templateId dan status (approved/rejected) wajib diisi.' },
        { status: 400 }
      );
    }

    const store = readWorkspaceStore();
    const list = Array.isArray(store.communityTemplates) ? store.communityTemplates : [];
    const idx = list.findIndex((t) => t.id === templateId);
    if (idx === -1) {
      return NextResponse.json(
        { error: 'Pengajuan template tidak ditemukan.' },
        { status: 404 }
      );
    }

    const nowIso = new Date().toISOString();
    const updated = {
      ...list[idx],
      status: decision,
      reviewedAt: nowIso,
      reviewedByEmail: authCheck.email,
      reviewNote:
        reviewNote ||
        (decision === 'approved'
          ? 'Disetujui untuk katalog publik.'
          : 'Ditolak oleh moderator.'),
    };

    list[idx] = updated;
    store.communityTemplates = list;
    writeWorkspaceStore(store);

    return NextResponse.json({ template: updated });
  } catch {
    return NextResponse.json(
      { error: 'Gagal memperbarui status template komunitas.' },
      { status: 400 }
    );
  }
}
