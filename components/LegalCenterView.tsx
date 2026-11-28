'use client';

import { useState } from 'react';
import { ExternalLink, Printer, Send } from 'lucide-react';
import {
  CHANGELOG_ENTRIES,
  LEGAL_DOCS,
  STORAGE_PROCESSORS,
} from '@/lib/legalData';
import type {
  AbuseEmailDeliverySummary,
  AbuseReportRecord,
  Language,
  LegalTabId,
} from '@/lib/types';

interface LegalCenterViewProps {
  lang: Language;
  activeTab: LegalTabId;
  onChangeTab: (tab: LegalTabId) => void;
}

export function LegalCenterView({
  lang,
  activeTab,
  onChangeTab,
}: LegalCenterViewProps) {
  const docs = LEGAL_DOCS[lang];
  const [category, setCategory] = useState('gay_rights_policy');
  const [targetUrl, setTargetUrl] = useState('https://');
  const [reporterEmail, setReporterEmail] = useState('');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedReport, setSubmittedReport] = useState<AbuseReportRecord | null>(null);
  const [emailDelivery, setEmailDelivery] = useState<AbuseEmailDeliverySummary | null>(null);

  const handleSubmitAbuse = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/legal/abuse-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          targetUrl,
          reporterEmail,
          details,
        }),
      });
      const data = (await res.json()) as {
        report?: AbuseReportRecord;
        emailDelivery?: AbuseEmailDeliverySummary;
        error?: string;
      };
      if (!res.ok || !data.report) {
        setErrorMsg(data.error ?? 'Gagal mengirim laporan.');
        return;
      }
      setSubmittedReport(data.report);
      setEmailDelivery(data.emailDelivery ?? null);
      setDetails('');
    } catch {
      setErrorMsg('Kesalahan jaringan saat mengirim laporan.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1000px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs text-blue-600 dark:text-blue-400">
            PT Galeri Langkah Bahagia Yuwana (galbay) · .gay · ccTLD .li · UU PDP &amp; ITE RI
          </p>
          <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {lang === 'id' ? 'Pusat Legal & Kepatuhan VZ Builder' : 'VZ Builder Legal & Compliance Center'}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1C212D] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>{lang === 'id' ? 'Cetak / PDF' : 'Print / PDF'}</span>
        </button>
      </div>

      {/* Tab Bar */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#171B24]">
        {(
          [
            ['terms', lang === 'id' ? 'Syarat & Ketentuan' : 'Terms of Service'],
            ['privacy', lang === 'id' ? 'Kebijakan Privasi' : 'Privacy Policy'],
            ['storage', lang === 'id' ? 'Penyimpanan & Sub-Prosesor' : 'Storage & Sub-Processors'],
            ['abuse', lang === 'id' ? 'Lapor Abuse / DMCA' : 'Report Abuse / DMCA'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => onChangeTab(id)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === id
                ? 'bg-white dark:bg-[#232938] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {(activeTab === 'terms' || activeTab === 'privacy') && (
        <div className="p-6 sm:p-8 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-6">
          {(activeTab === 'terms' ? docs.terms : docs.privacy).map((sec) => (
            <section key={sec.id} className="space-y-3 max-w-3xl">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {sec.heading}
              </h2>
              {sec.paragraphs.map((p, idx) => (
                <p
                  key={idx}
                  className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed"
                >
                  {p}
                </p>
              ))}
              {sec.bullets && (
                <ul className="space-y-2 pt-1 text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
                  {sec.bullets.map((b, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {b}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      )}

      {activeTab === 'storage' && (
        <div className="rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0F1218] text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 font-semibold">Penyedia / Infrastruktur</th>
                  <th className="py-3 px-4 font-semibold">Peran</th>
                  <th className="py-3 px-4 font-semibold">Data yang Disimpan</th>
                  <th className="py-3 px-4 font-semibold text-right">Kebijakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E232E]">
                {STORAGE_PROCESSORS.map((row) => (
                  <tr key={row.provider}>
                    <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-white">
                      {row.provider}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">
                      {lang === 'id' ? row.roleId : row.roleEn}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 leading-relaxed">
                      {lang === 'id' ? row.dataStoredId : row.dataStoredEn}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <a
                        href={row.policyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline font-medium"
                      >
                        <span>Buka</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'abuse' && (
        <div className="p-6 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-5 max-w-2xl">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {lang === 'id'
                ? 'Formulir Laporan Pelanggaran, Abuse & DMCA'
                : 'Abuse, Registry Violation & DMCA Report Form'}
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Eskalasi langsung: <span className="font-mono">abuse@imy.li</span> ·{' '}
              <span className="font-mono">legal@vz.gay</span> ·{' '}
              <span className="font-mono">privacy@vz.gay</span>
            </p>
          </div>

          {submittedReport && (
            <div className="p-4 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-xs space-y-1 text-emerald-900 dark:text-emerald-200">
              <div className="font-semibold">
                {lang === 'id' ? 'Laporan Diterima & Tercatat' : 'Report Received & Recorded'}
              </div>
              <div className="font-mono tabular-nums">
                {lang === 'id' ? 'Nomor Tiket:' : 'Ticket ID:'} {submittedReport.ticketId}
              </div>
              <div className="break-all">Target: {submittedReport.targetUrl}</div>
              {emailDelivery?.status === 'sent' && (
                <div className="pt-1 text-emerald-800 dark:text-emerald-300">
                  {lang === 'id'
                    ? `Eskalasi email ke tim moderasi dan tanda terima ke ${submittedReport.reporterEmail} telah dikirim.`
                    : `Escalation email to moderation and confirmation receipt to ${submittedReport.reporterEmail} have been sent.`}
                </div>
              )}
              {emailDelivery?.status === 'partial' && (
                <div className="pt-1 text-amber-800 dark:text-amber-300">
                  {lang === 'id'
                    ? 'Tiket tercatat dan sebagian notifikasi email berhasil dikirim.'
                    : 'Ticket recorded and partial email notifications were delivered.'}
                </div>
              )}
              {(emailDelivery?.status === 'skipped_unconfigured' ||
                emailDelivery?.status === 'failed') && (
                <div className="pt-1 text-slate-700 dark:text-slate-300">
                  {lang === 'id'
                    ? 'Tiket tersimpan ke antrean moderasi internal. Simpan nomor tiket ini sebagai referensi.'
                    : 'Ticket saved to the internal moderation queue. Please keep this ticket ID for reference.'}
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleSubmitAbuse} className="space-y-3.5">
            <div>
              <label
                htmlFor="abuse-category"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Kategori Pelanggaran
              </label>
              <select
                id="abuse-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
              >
                <option value="gay_rights_policy">Pelanggaran Kebijakan TLD .gay (GoDaddy Rights)</option>
                <option value="li_phishing_spam">Phishing / Spam ccTLD .li (SWITCH)</option>
                <option value="marketplace_fraud">Penipuan Toko (*.jajanan.online)</option>
                <option value="dmca_copyright">Hak Cipta / DMCA (*.kaca.blog / *.orgz.top)</option>
                <option value="uu_pdp_privacy">Permintaan Penghapusan Data (UU PDP RI)</option>
                <option value="other">Lainnya</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="abuse-url"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                URL Subdomain / Halaman Target
              </label>
              <input
                id="abuse-url"
                type="url"
                required
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
                placeholder="https://contoh.jajanan.online"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="abuse-email"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Email Pelapor
              </label>
              <input
                id="abuse-email"
                type="email"
                required
                value={reporterEmail}
                onChange={(e) => setReporterEmail(e.target.value)}
                placeholder="nama@domain.com"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="abuse-details"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Uraian &amp; Bukti Pelanggaran (min. 15 karakter)
              </label>
              <textarea
                id="abuse-details"
                rows={4}
                required
                minLength={15}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
              />
            </div>

            {errorMsg && (
              <p className="text-xs text-red-600 dark:text-red-400">{errorMsg}</p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{submitting ? 'Mengirim...' : 'Kirim Laporan & Buat Tiket'}</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

export function ChangelogView({ lang }: { lang: Language }) {
  const [filter, setFilter] = useState<'all' | 'seo' | 'security' | 'builder' | 'autopost' | 'legal'>('all');
  const latestVersion = CHANGELOG_ENTRIES[0]?.version ?? 'v0.5.0-dev';
  const filtered = CHANGELOG_ENTRIES.filter((entry) =>
    filter === 'all' ? true : entry.category === filter
  );

  return (
    <div className="max-w-[1000px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <p className="font-mono text-xs text-amber-700 dark:text-amber-400">
          {latestVersion} · Under Development · builder.vz.gay / business.vz.gay / go-blog.vz.gay
        </p>
        <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
          {lang === 'id'
            ? 'Changelog Pengembangan VZ Builder'
            : 'VZ Builder Development Changelog'}
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
          {lang === 'id'
            ? 'Catatan pembaruan aktif selama tahap pengembangan sebelum peluncuran produksi penuh.'
            : 'Active development log tracking milestones ahead of full production launch.'}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#171B24] w-fit max-w-full">
        {(
          [
            ['all', lang === 'id' ? 'Semua' : 'All'],
            ['seo', 'SEO & Brand'],
            ['security', lang === 'id' ? 'Keamanan & QA' : 'Security & QA'],
            ['autopost', 'Auto-Posting'],
            ['builder', 'Builder & Marketplace'],
            ['legal', 'Domain & Legal'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              filter === key
                ? 'bg-white dark:bg-[#232938] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {filtered.map((entry) => (
          <article
            key={entry.version}
            className="p-6 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-3"
          >
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-blue-600 dark:text-blue-400">
                {entry.version}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{entry.date}</span>
              <span aria-hidden="true">·</span>
              <span className="text-amber-700 dark:text-amber-400">Under Development</span>
            </div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {entry.title[lang]}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {entry.summary[lang]}
            </p>
            <ul className="space-y-1.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
              {entry.items[lang].map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </div>
  );
}
