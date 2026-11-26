import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { readWorkspaceStore, writeWorkspaceStore } from '@/lib/serverStore';

const ALLOWED_CATEGORIES = new Set([
  'gay_rights_policy',
  'li_phishing_spam',
  'dmca_copyright',
  'uu_pdp_privacy',
  'marketplace_fraud',
  'other',
]);

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      category?: unknown;
      targetUrl?: unknown;
      reporterEmail?: unknown;
      details?: unknown;
    };

    const category = typeof body.category === 'string' ? body.category.trim() : '';
    const targetUrl = typeof body.targetUrl === 'string' ? body.targetUrl.trim() : '';
    const reporterEmail = typeof body.reporterEmail === 'string' ? body.reporterEmail.trim() : '';
    const details = typeof body.details === 'string' ? body.details.trim() : '';

    if (!ALLOWED_CATEGORIES.has(category)) {
      return NextResponse.json({ error: 'Kategori laporan tidak valid.' }, { status: 400 });
    }

    if (!targetUrl.startsWith('https://') && !targetUrl.startsWith('http://')) {
      return NextResponse.json(
        { error: 'URL target wajib dimulai dengan https:// atau http://.' },
        { status: 400 }
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reporterEmail)) {
      return NextResponse.json({ error: 'Alamat email pelapor tidak valid.' }, { status: 400 });
    }

    if (details.length < 15 || details.length > 2000) {
      return NextResponse.json(
        { error: 'Deskripsi laporan harus antara 15 hingga 2000 karakter.' },
        { status: 400 }
      );
    }

    const ticketId = `VZB-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const record = {
      ticketId,
      category,
      targetUrl: targetUrl.slice(0, 300),
      reporterEmail: reporterEmail.slice(0, 140),
      details,
      submittedAt: new Date().toISOString(),
    };

    const store = readWorkspaceStore();
    store.abuseReports.unshift(record);
    store.abuseReports = store.abuseReports.slice(0, 200);
    writeWorkspaceStore(store);

    return NextResponse.json({ ok: true, report: record }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Gagal memproses laporan.' }, { status: 400 });
  }
}
