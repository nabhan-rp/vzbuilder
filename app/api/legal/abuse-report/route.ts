import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { saveAbuseReportRecord } from '@/lib/abuseStore';
import {
  isValidSimpleEmail,
  sendAbuseReportEmails,
  stripEmailHeaderControlChars,
} from '@/lib/brevoAbuseMailer';
import type { AbuseReportRecord } from '@/lib/types';

const ALLOWED_CATEGORIES = new Set([
  'gay_rights_policy',
  'li_phishing_spam',
  'dmca_copyright',
  'uu_pdp_privacy',
  'marketplace_fraud',
  'other',
]);

function normalizeAndValidateTargetUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (!parsed.hostname) return null;
    return parsed.toString().slice(0, 300);
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      category?: unknown;
      targetUrl?: unknown;
      reporterEmail?: unknown;
      details?: unknown;
    };

    const category = typeof body.category === 'string' ? body.category.trim() : '';
    const rawTargetUrl = typeof body.targetUrl === 'string' ? body.targetUrl.trim() : '';
    const reporterEmail =
      typeof body.reporterEmail === 'string'
        ? stripEmailHeaderControlChars(body.reporterEmail).slice(0, 140)
        : '';
    const details = typeof body.details === 'string' ? body.details.trim() : '';

    if (!ALLOWED_CATEGORIES.has(category)) {
      return NextResponse.json({ error: 'Kategori laporan tidak valid.' }, { status: 400 });
    }

    const normalizedUrl = normalizeAndValidateTargetUrl(rawTargetUrl);
    if (!normalizedUrl) {
      return NextResponse.json(
        { error: 'URL target wajib berupa tautan valid dengan awalan https:// atau http://.' },
        { status: 400 }
      );
    }

    if (!isValidSimpleEmail(reporterEmail)) {
      return NextResponse.json({ error: 'Alamat email pelapor tidak valid.' }, { status: 400 });
    }

    if (details.length < 15 || details.length > 2000) {
      return NextResponse.json(
        { error: 'Deskripsi laporan harus antara 15 hingga 2000 karakter.' },
        { status: 400 }
      );
    }

    const ticketId = `VZB-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const record: AbuseReportRecord = {
      ticketId,
      category,
      targetUrl: normalizedUrl,
      reporterEmail,
      details,
      submittedAt: new Date().toISOString(),
    };

    await saveAbuseReportRecord(record);
    const emailDelivery = await sendAbuseReportEmails(record);

    return NextResponse.json(
      {
        ok: true,
        report: record,
        emailDelivery,
      },
      {
        status: 201,
        headers: { 'Cache-Control': 'no-store' },
      }
    );
  } catch {
    return NextResponse.json({ error: 'Gagal memproses laporan.' }, { status: 400 });
  }
}
