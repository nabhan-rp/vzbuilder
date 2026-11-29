'use client';

import { useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Play,
  Plus,
  Send,
  Terminal,
  Trash2,
} from 'lucide-react';
import { UI_COPY } from '@/lib/i18n';
import type {
  AutoPostJob,
  AutoPostLog,
  AutoPostPayloadType,
  AutoPostRecurrence,
  Language,
  SiteProject,
} from '@/lib/types';

interface AutoPostViewProps {
  lang: Language;
  sites: SiteProject[];
  jobs: AutoPostJob[];
  logs: AutoPostLog[];
  getAuthHeaders?: () => Promise<Record<string, string>>;
  onRefreshAll: (payload: {
    sites?: SiteProject[];
    jobs: AutoPostJob[];
    logs: AutoPostLog[];
  }) => void;
}

export function AutoPostView({
  lang,
  sites,
  jobs,
  logs,
  getAuthHeaders,
  onRefreshAll,
}: AutoPostViewProps) {
  const t = UI_COPY[lang].autopost;
  const st = UI_COPY[lang].status;

  const [siteId, setSiteId] = useState<string>(sites[0]?.id ?? '');
  const selectedSite = sites.find((s) => s.id === siteId) ?? sites[0] ?? null;

  const [payloadType, setPayloadType] = useState<AutoPostPayloadType>(
    selectedSite?.service === 'business'
      ? 'product_launch'
      : selectedSite?.service === 'blog'
        ? 'blog_article'
        : 'site_announcement'
  );
  const [title, setTitle] = useState('');
  const [excerpt, setExcerpt] = useState('');
  const [body, setBody] = useState('');
  const [tagsText, setTagsText] = useState('auto-post, vz-builder');
  const [priceIdr, setPriceIdr] = useState('85000');
  const [stock, setStock] = useState('25');
  const [dueNow, setDueNow] = useState(true);
  const [scheduledLocal, setScheduledLocal] = useState(() => {
    const d = new Date(Date.now() + 3600 * 1000);
    return d.toISOString().slice(0, 16);
  });
  const [recurrence, setRecurrence] = useState<AutoPostRecurrence>('once');

  const [submitting, setSubmitting] = useState(false);
  const [runningCron, setRunningCron] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  const handleSiteChange = (nextId: string) => {
    setSiteId(nextId);
    const s = sites.find((item) => item.id === nextId);
    if (s) {
      setPayloadType(
        s.service === 'business'
          ? 'product_launch'
          : s.service === 'blog'
            ? 'blog_article'
            : 'site_announcement'
      );
    }
  };

  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSite || title.trim().length < 3 || body.trim().length < 5) return;
    setSubmitting(true);
    setBannerMessage(null);
    try {
      const scheduledAt = dueNow
        ? new Date(Date.now() - 60_000).toISOString()
        : new Date(scheduledLocal).toISOString();

      const authHeaders = getAuthHeaders ? await getAuthHeaders() : {};
      const res = await fetch('/api/autopost', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          siteId: selectedSite.id,
          payloadType,
          title: title.trim(),
          excerpt: excerpt.trim(),
          body: body.trim(),
          tags: tagsText
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean),
          scheduledAt,
          recurrence,
          productPriceIdr: payloadType === 'product_launch' ? Number(priceIdr) || 49000 : undefined,
          productStock: payloadType === 'product_launch' ? Number(stock) || 20 : undefined,
        }),
      });
      const data = (await res.json()) as { job?: AutoPostJob; error?: string };
      if (!res.ok || !data.job) {
        setBannerMessage(data.error ?? 'Gagal menambahkan jadwal.');
        return;
      }

      onRefreshAll({
        jobs: [data.job, ...jobs],
        logs,
      });
      setTitle('');
      setExcerpt('');
      setBody('');
      setBannerMessage(
        `Jadwal "${data.job.title}" ditambahkan ke antrean untuk ${data.job.siteHostname}.`
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleRunCron = async (targetJobId?: string, forceImmediate = false) => {
    setRunningCron(true);
    setBannerMessage(null);
    try {
      const authHeaders = getAuthHeaders ? await getAuthHeaders() : {};
      const res = await fetch('/api/autopost/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          jobId: targetJobId,
          forceImmediate,
        }),
      });
      const data = (await res.json()) as {
        publishedCount?: number;
        sites?: SiteProject[];
        jobs?: AutoPostJob[];
        logs?: AutoPostLog[];
        error?: string;
      };
      if (res.ok && data.jobs && data.logs) {
        onRefreshAll({
          sites: data.sites,
          jobs: data.jobs,
          logs: data.logs,
        });
        setBannerMessage(
          (data.publishedCount ?? 0) > 0
            ? `Berhasil mempublikasikan ${data.publishedCount} item ke subdomain tujuan dan memperbarui RSS/Sitemap.`
            : 'Tidak ada jadwal yang jatuh tempo saat ini. Gunakan tombol "Terbitkan Sekarang" pada item tertentu jika ingin langsung tayang.'
        );
      } else if (!res.ok) {
        setBannerMessage(data.error ?? 'Gagal menjalankan jadwal auto-posting.');
      }
    } finally {
      setRunningCron(false);
    }
  };

  const handleDeleteJob = async (id: string) => {
    const authHeaders = getAuthHeaders ? await getAuthHeaders() : {};
    const res = await fetch(`/api/autopost?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    if (res.ok) {
      onRefreshAll({
        jobs: jobs.filter((j) => j.id !== id),
        logs,
      });
    }
  };

  const webhookCurl = selectedSite
    ? `curl -X POST https://builder.vz.gay/api/autopost/webhook/${selectedSite.id} \\\n  -H "Authorization: Bearer <TOKEN_WEBHOOK_ANDA>" \\\n  -H "Content-Type: application/json" \\\n  -d '{"title":"Rilis Otomatis","excerpt":"Dipublikasikan via Webhook","content":"Konten otomatis untuk ${selectedSite.hostname}"}'`
    : '';

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="max-w-3xl">
          <p className="font-mono text-xs text-blue-600 dark:text-blue-400">
            Publikasi Terjadwal · Otomasi Konten · Webhook API
          </p>
          <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white text-balance">
            {t.title}
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {t.subtitle}
          </p>
        </div>

        <button
          type="button"
          disabled={runningCron}
          onClick={() => handleRunCron(undefined, false)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Play className="w-4 h-4" />
          <span>{runningCron ? t.runningCron : t.runCronNow}</span>
        </button>
      </div>

      {bannerMessage && (
        <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/50 text-xs text-blue-900 dark:text-blue-200">
          {bannerMessage}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Schedule New Auto-Post Form */}
        <form
          onSubmit={handleCreateJob}
          className="lg:col-span-5 p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-3.5 self-start"
        >
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            {t.newJobTitle}
          </h2>

          <div>
            <label
              htmlFor="ap-site"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {t.targetSite}
            </label>
            <select
              id="ap-site"
              value={selectedSite?.id ?? ''}
              onChange={(e) => handleSiteChange(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white"
            >
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.hostname} ({s.service})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="ap-type"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                {t.payloadType}
              </label>
              <select
                id="ap-type"
                value={payloadType}
                onChange={(e) => setPayloadType(e.target.value as AutoPostPayloadType)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
              >
                <option value="blog_article">Artikel Blog</option>
                <option value="site_announcement">Pengumuman Situs</option>
                <option value="product_launch">Rilis Produk Marketplace</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="ap-recurrence"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                {t.recurrence}
              </label>
              <select
                id="ap-recurrence"
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as AutoPostRecurrence)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
              >
                <option value="once">Sekali Tayang</option>
                <option value="daily">Harian</option>
                <option value="weekly">Mingguan</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="ap-title"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {t.postTitle}
            </label>
            <input
              id="ap-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Panduan Optimasi SEO Subdomain Wildcard"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label
              htmlFor="ap-excerpt"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {t.postExcerpt}
            </label>
            <input
              id="ap-excerpt"
              type="text"
              value={excerpt}
              onChange={(e) => setExcerpt(e.target.value)}
              placeholder="Ringkasan untuk feed RSS dan kartu pratinjau..."
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
            />
          </div>

          {payloadType === 'product_launch' && (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Harga (IDR)
                </label>
                <input
                  type="number"
                  value={priceIdr}
                  onChange={(e) => setPriceIdr(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Stok Awal
                </label>
                <input
                  type="number"
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="ap-body"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {t.postBody}
            </label>
            <textarea
              id="ap-body"
              rows={4}
              required
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Tulis isi artikel, pembaruan halaman, atau deskripsi produk..."
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs font-mono text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label
              htmlFor="ap-tags"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Tag
            </label>
            <input
              id="ap-tags"
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div className="space-y-2 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={dueNow}
                onChange={(e) => setDueNow(e.target.checked)}
              />
              <span>{t.makeDueNow}</span>
            </label>
            {!dueNow && (
              <input
                type="datetime-local"
                aria-label={t.scheduleAt}
                value={scheduledLocal}
                onChange={(e) => setScheduledLocal(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white"
              />
            )}
          </div>

          <button
            type="submit"
            disabled={submitting || !selectedSite}
            className="w-full py-2.5 px-4 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t.createJob}</span>
          </button>
        </form>

        {/* Right: Queue + Webhook + Execution Logs */}
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#232732] flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {t.queueTitle} ({jobs.length})
              </h2>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                Otomatis terjadwal
              </span>
            </div>

            {jobs.length === 0 ? (
              <div className="p-6 text-xs text-slate-500">
                Belum ada antrean auto-post.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-[#1E232E]">
                {jobs.map((job) => (
                  <div
                    key={job.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap overflow-hidden">
                        <span className="text-blue-600 dark:text-blue-400 truncate">
                          {job.siteHostname}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="shrink-0">
                          {job.payloadType === 'blog_article'
                            ? 'Artikel'
                            : job.payloadType === 'product_launch'
                              ? 'Produk'
                              : 'Pengumuman'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="shrink-0">{job.recurrence}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`shrink-0 font-semibold ${
                            job.status === 'published'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {st[job.status]}
                        </span>
                      </div>
                      <h3 className="mt-1 text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {job.title}
                      </h3>
                      <p className="mt-0.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        <span>Jadwal: {job.scheduledAt.replace('T', ' ').slice(0, 16)} UTC</span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {job.status === 'scheduled' && (
                        <button
                          type="button"
                          disabled={runningCron}
                          onClick={() => handleRunCron(job.id, true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Send className="w-3 h-3" />
                          <span>{t.publishNowBtn}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteJob(job.id)}
                        aria-label={`Hapus jadwal ${job.title}`}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Webhook cURL panel */}
          {selectedSite && (
            <div className="p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    {t.webhookTitle}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(webhookCurl).catch(() => {});
                    setCopiedWebhook(true);
                    setTimeout(() => setCopiedWebhook(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 cursor-pointer"
                >
                  {copiedWebhook ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedWebhook ? 'Tersalin' : 'Salin cURL'}</span>
                </button>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">{t.webhookDesc}</p>
              <pre className="p-3 rounded-lg bg-[#0B0D11] text-slate-200 font-mono text-[11px] overflow-x-auto leading-relaxed">
                {webhookCurl}
              </pre>
            </div>
          )}

          {/* Execution Logs */}
          <div className="rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#232732]">
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                {t.logsTitle}
              </h2>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-[#1E232E] max-h-64 overflow-y-auto">
              {logs.length === 0 ? (
                <p className="p-4 text-xs text-slate-500">Belum ada riwayat eksekusi.</p>
              ) : (
                logs.map((log) => (
                  <div key={log.id} className="px-4 py-3 text-xs flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <span className="font-mono text-[11px] text-blue-600 dark:text-blue-400">
                        [{log.trigger}] {log.siteHostname}
                      </span>
                      <p className="text-slate-700 dark:text-slate-300 mt-0.5">{log.message}</p>
                    </div>
                    <span className="font-mono text-[11px] text-slate-400 whitespace-nowrap shrink-0 tabular-nums">
                      {log.executedAt.replace('T', ' ').slice(0, 16)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
