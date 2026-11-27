import type { AbuseEmailDeliverySummary, AbuseReportRecord } from './types';

export const BREVO_API_ENDPOINT = 'https://api.brevo.com/v3/smtp/email';
export const DEFAULT_BREVO_SENDER_EMAIL = 'noreply@imy.li';
export const DEFAULT_BREVO_SENDER_NAME = 'VZ Builder Trust & Safety';
export const DEFAULT_BREVO_MODERATION_RECIPIENTS = ['abuse@imy.li', 'legal@vz.gay'] as const;

export const ABUSE_CATEGORY_LABELS: Record<string, { id: string; en: string }> = {
  gay_rights_policy: {
    id: 'Pelanggaran Kebijakan TLD .gay (GoDaddy Rights)',
    en: '.gay TLD Rights Policy Violation',
  },
  li_phishing_spam: {
    id: 'Phishing / Spam ccTLD .li (SWITCH)',
    en: 'ccTLD .li Phishing / Spam',
  },
  marketplace_fraud: {
    id: 'Penipuan Toko (*.jajanan.online)',
    en: 'Storefront Fraud (*.jajanan.online)',
  },
  dmca_copyright: {
    id: 'Hak Cipta / DMCA (*.kaca.blog / *.orgz.top)',
    en: 'Copyright / DMCA Takedown',
  },
  uu_pdp_privacy: {
    id: 'Permintaan Penghapusan Data (UU PDP RI)',
    en: 'Data Erasure Request (UU PDP)',
  },
  other: {
    id: 'Lainnya',
    en: 'Other Violation',
  },
};

export interface BrevoMailerConfig {
  apiKey: string;
  senderEmail: string;
  senderName: string;
  moderationRecipients: Array<{ email: string }>;
}

export interface BrevoSmtpEmailPayload {
  sender: { email: string; name: string };
  to: Array<{ email: string }>;
  replyTo?: { email: string };
  subject: string;
  htmlContent: string;
  textContent: string;
  tags: string[];
}

export function escapeEmailHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function stripEmailHeaderControlChars(raw: string): string {
  return raw.replace(/[\r\n\t\x00-\x1f\x7f]+/g, ' ').replace(/\s+/g, ' ').trim();
}

export function isValidSimpleEmail(raw: string): boolean {
  return /^[^\s@<>(),;:"[\]\\]+@[^\s@<>(),;:"[\]\\]+\.[^\s@<>(),;:"[\]\\]+$/.test(raw.trim());
}

export function parseModerationRecipients(raw: string | undefined): Array<{ email: string }> {
  const source = raw?.trim()
    ? raw.split(/[,\s;]+/)
    : [...DEFAULT_BREVO_MODERATION_RECIPIENTS];
  const seen = new Set<string>();
  const list: Array<{ email: string }> = [];

  for (const item of source) {
    const clean = stripEmailHeaderControlChars(item).toLowerCase();
    if (clean && isValidSimpleEmail(clean) && !seen.has(clean)) {
      seen.add(clean);
      list.push({ email: clean });
    }
  }

  if (list.length === 0) {
    return DEFAULT_BREVO_MODERATION_RECIPIENTS.map((email) => ({ email }));
  }

  return list;
}

export function sanitizeReportUrlForEmail(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // fallback below
  }
  return stripEmailHeaderControlChars(rawUrl).slice(0, 300);
}

export function getAbuseCategoryLabel(category: string, lang: 'id' | 'en' = 'id'): string {
  return ABUSE_CATEGORY_LABELS[category]?.[lang] ?? category;
}

export function buildModerationEmailPayload(
  report: AbuseReportRecord,
  config: Omit<BrevoMailerConfig, 'apiKey'>
): BrevoSmtpEmailPayload {
  const safeTicket = stripEmailHeaderControlChars(report.ticketId);
  const categoryLabel = stripEmailHeaderControlChars(getAbuseCategoryLabel(report.category, 'id'));
  const safeUrl = sanitizeReportUrlForEmail(report.targetUrl);
  const safeReporter = stripEmailHeaderControlChars(report.reporterEmail);
  const safeSubmittedAt = stripEmailHeaderControlChars(report.submittedAt);

  const subject = `[VZ Builder Abuse] ${safeTicket} — ${categoryLabel}`;
  const htmlDetails = escapeEmailHtml(report.details).replace(/\n/g, '<br />');

  const htmlContent = `<!doctype html>
<html lang="id">
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f8fafc;color:#0f172a;padding:24px;margin:0;">
  <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;padding:24px;">
    <p style="margin:0 0 8px;font-size:12px;color:#2563eb;font-family:monospace;">VZ BUILDER · TRUST &amp; SAFETY ESCALATION</p>
    <h1 style="margin:0 0 16px;font-size:18px;line-height:1.35;">Laporan Abuse / DMCA Baru: ${escapeEmailHtml(safeTicket)}</h1>
    <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">
      <tr><td style="padding:8px 0;color:#64748b;width:150px;">Nomor Tiket</td><td style="padding:8px 0;font-family:monospace;font-weight:600;">${escapeEmailHtml(safeTicket)}</td></tr>
      <tr><td style="padding:8px 0;color:#64748b;">Kategori</td><td style="padding:8px 0;">${escapeEmailHtml(categoryLabel)}</td></tr>
      <tr><td style="padding:8px 0;color:#64748b;">URL Target</td><td style="padding:8px 0;font-family:monospace;word-break:break-all;">${escapeEmailHtml(safeUrl)}</td></tr>
      <tr><td style="padding:8px 0;color:#64748b;">Email Pelapor</td><td style="padding:8px 0;font-family:monospace;">${escapeEmailHtml(safeReporter)}</td></tr>
      <tr><td style="padding:8px 0;color:#64748b;">Waktu Masuk (UTC)</td><td style="padding:8px 0;font-family:monospace;">${escapeEmailHtml(safeSubmittedAt)}</td></tr>
    </table>
    <div style="padding:14px 16px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:13px;line-height:1.6;">
      <div style="font-weight:600;margin-bottom:6px;color:#334155;">Uraian &amp; Bukti Pelanggaran</div>
      <div>${htmlDetails}</div>
    </div>
    <p style="margin:18px 0 0;font-size:12px;color:#64748b;">
      Tinjau dan kelola tiket ini melalui panel Kotak Masuk Abuse di <strong>https://builder.vz.gay/moderation</strong>.
    </p>
  </div>
</body>
</html>`;

  const textContent = [
    `VZ Builder — Eskalasi Laporan Abuse / DMCA`,
    `Nomor Tiket : ${safeTicket}`,
    `Kategori    : ${categoryLabel}`,
    `URL Target  : ${safeUrl}`,
    `Pelapor     : ${safeReporter}`,
    `Waktu (UTC) : ${safeSubmittedAt}`,
    ``,
    `Uraian & Bukti:`,
    report.details,
    ``,
    `Panel Moderasi: https://builder.vz.gay/moderation`,
  ].join('\n');

  const payload: BrevoSmtpEmailPayload = {
    sender: {
      email: config.senderEmail,
      name: config.senderName,
    },
    to: config.moderationRecipients,
    subject,
    htmlContent,
    textContent,
    tags: ['vz-builder', 'abuse-escalation'],
  };

  if (isValidSimpleEmail(safeReporter)) {
    payload.replyTo = { email: safeReporter };
  }

  return payload;
}

export function buildReporterReceiptEmailPayload(
  report: AbuseReportRecord,
  config: Omit<BrevoMailerConfig, 'apiKey'>
): BrevoSmtpEmailPayload {
  const safeTicket = stripEmailHeaderControlChars(report.ticketId);
  const categoryLabel = stripEmailHeaderControlChars(getAbuseCategoryLabel(report.category, 'id'));
  const safeUrl = sanitizeReportUrlForEmail(report.targetUrl);
  const safeReporter = stripEmailHeaderControlChars(report.reporterEmail);
  const safeSubmittedAt = stripEmailHeaderControlChars(report.submittedAt);

  const subject = `[Tanda Terima ${safeTicket}] Laporan Abuse / DMCA VZ Builder Diterima`;

  const htmlContent = `<!doctype html>
<html lang="id">
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f8fafc;color:#0f172a;padding:24px;margin:0;">
  <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;padding:24px;">
    <p style="margin:0 0 8px;font-size:12px;color:#2563eb;font-family:monospace;">VZ BUILDER · PT GALERI LANGKAH BAHAGIA YUWANA (GALBAY)</p>
    <h1 style="margin:0 0 12px;font-size:18px;line-height:1.35;">Terima Kasih — Laporan Anda Telah Tercatat</h1>
    <p style="margin:0 0 16px;font-size:13px;line-height:1.6;color:#334155;">
      Laporan pelanggaran Anda pada ekosistem VZ Builder (<strong>builder.vz.gay</strong>, <strong>business.vz.gay</strong>, <strong>go-blog.vz.gay</strong>) telah kami terima dan diteruskan ke tim Trust &amp; Safety.
    </p>
    <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">
      <tr><td style="padding:8px 0;color:#64748b;width:150px;">Nomor Tiket</td><td style="padding:8px 0;font-family:monospace;font-weight:600;">${escapeEmailHtml(safeTicket)}</td></tr>
      <tr><td style="padding:8px 0;color:#64748b;">Kategori</td><td style="padding:8px 0;">${escapeEmailHtml(categoryLabel)}</td></tr>
      <tr><td style="padding:8px 0;color:#64748b;">URL Target</td><td style="padding:8px 0;font-family:monospace;word-break:break-all;">${escapeEmailHtml(safeUrl)}</td></tr>
      <tr><td style="padding:8px 0;color:#64748b;">Waktu Tercatat</td><td style="padding:8px 0;font-family:monospace;">${escapeEmailHtml(safeSubmittedAt)}</td></tr>
    </table>
    <p style="margin:0;font-size:12px;line-height:1.6;color:#64748b;">
      Simpan nomor tiket <strong>${escapeEmailHtml(safeTicket)}</strong> sebagai referensi. Untuk bukti tambahan, balas atau hubungi <strong>abuse@imy.li</strong> maupun <strong>legal@vz.gay</strong> dengan mencantumkan nomor tiket tersebut.
    </p>
  </div>
</body>
</html>`;

  const textContent = [
    `Tanda Terima Laporan Abuse / DMCA — VZ Builder`,
    `PT Galeri Langkah Bahagia Yuwana (galbay)`,
    ``,
    `Nomor Tiket : ${safeTicket}`,
    `Kategori    : ${categoryLabel}`,
    `URL Target  : ${safeUrl}`,
    `Waktu (UTC) : ${safeSubmittedAt}`,
    ``,
    `Laporan Anda telah diteruskan ke tim moderasi kami (abuse@imy.li / legal@vz.gay).`,
    `Cantumkan nomor tiket ${safeTicket} apabila Anda ingin mengirimkan bukti tambahan.`,
  ].join('\n');

  return {
    sender: {
      email: config.senderEmail,
      name: config.senderName,
    },
    to: [{ email: safeReporter }],
    replyTo: { email: config.moderationRecipients[0]?.email ?? 'abuse@imy.li' },
    subject,
    htmlContent,
    textContent,
    tags: ['vz-builder', 'abuse-receipt'],
  };
}

async function resolveBrevoConfig(
  overrides?: Partial<Record<string, string | undefined>>
): Promise<BrevoMailerConfig> {
  let cfEnv: Record<string, unknown> | undefined;
  try {
    const cf = await import('@opennextjs/cloudflare');
    if (typeof cf.getCloudflareContext === 'function') {
      const ctx = await cf.getCloudflareContext({ async: true });
      cfEnv = ctx?.env as Record<string, unknown> | undefined;
    }
  } catch {
    // Running outside Cloudflare Workers runtime
  }

  const pick = (key: string): string => {
    const overrideVal = overrides?.[key];
    if (typeof overrideVal === 'string' && overrideVal.trim()) return overrideVal.trim();
    const cfVal = cfEnv?.[key];
    if (typeof cfVal === 'string' && cfVal.trim()) return cfVal.trim();
    const procVal = process.env[key];
    if (typeof procVal === 'string' && procVal.trim()) return procVal.trim();
    return '';
  };

  const apiKey = pick('BREVO_API_KEY');
  const rawSenderEmail = stripEmailHeaderControlChars(pick('BREVO_SENDER_EMAIL'));
  const senderEmail = isValidSimpleEmail(rawSenderEmail)
    ? rawSenderEmail
    : DEFAULT_BREVO_SENDER_EMAIL;
  const senderName =
    stripEmailHeaderControlChars(pick('BREVO_SENDER_NAME')) || DEFAULT_BREVO_SENDER_NAME;
  const moderationRecipients = parseModerationRecipients(pick('BREVO_MODERATION_RECIPIENTS'));

  return {
    apiKey,
    senderEmail,
    senderName,
    moderationRecipients,
  };
}

async function postBrevoEmail(
  apiKey: string,
  payload: BrevoSmtpEmailPayload
): Promise<boolean> {
  try {
    const response = await fetch(BREVO_API_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'api-key': apiKey,
      },
      body: JSON.stringify(payload),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export async function sendAbuseReportEmails(
  report: AbuseReportRecord,
  envOverrides?: Partial<Record<string, string | undefined>>
): Promise<AbuseEmailDeliverySummary> {
  const config = await resolveBrevoConfig(envOverrides);

  if (!config.apiKey) {
    return {
      status: 'skipped_unconfigured',
      moderationSent: false,
      reporterReceiptSent: false,
    };
  }

  const moderationPayload = buildModerationEmailPayload(report, config);
  const receiptPayload = buildReporterReceiptEmailPayload(report, config);

  const [moderationSent, reporterReceiptSent] = await Promise.all([
    postBrevoEmail(config.apiKey, moderationPayload),
    isValidSimpleEmail(report.reporterEmail)
      ? postBrevoEmail(config.apiKey, receiptPayload)
      : Promise.resolve(false),
  ]);

  if (moderationSent && reporterReceiptSent) {
    return {
      status: 'sent',
      moderationSent: true,
      reporterReceiptSent: true,
    };
  }

  if (moderationSent || reporterReceiptSent) {
    return {
      status: 'partial',
      moderationSent,
      reporterReceiptSent,
    };
  }

  return {
    status: 'failed',
    moderationSent: false,
    reporterReceiptSent: false,
  };
}

export async function sendCollaboratorInviteEmail(
  payload: BrevoSmtpEmailPayload,
  envOverrides?: Partial<Record<string, string | undefined>>
): Promise<'sent' | 'skipped_unconfigured' | 'failed'> {
  const config = await resolveBrevoConfig(envOverrides);
  if (!config.apiKey) {
    return 'skipped_unconfigured';
  }
  const normalizedPayload: BrevoSmtpEmailPayload = {
    ...payload,
    sender: {
      email: config.senderEmail || payload.sender.email,
      name: config.senderName || payload.sender.name,
    },
  };
  const ok = await postBrevoEmail(config.apiKey, normalizedPayload);
  return ok ? 'sent' : 'failed';
}

