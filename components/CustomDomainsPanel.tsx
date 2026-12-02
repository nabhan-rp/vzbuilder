'use client';

import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Globe,
  Loader2,
  Plus,
  RefreshCw,
  Star,
  Trash2,
  XCircle,
} from 'lucide-react';
import { buildAuthorizedHeaders } from '@/lib/auth0Helpers';
import {
  CUSTOM_CNAME_TARGET_OPTIONS,
  DEFAULT_CUSTOM_CNAME_TARGET,
  type AllowedCustomCnameTarget,
} from '@/lib/customDomains';
import type { CustomDomainRecord, Language, SiteProject } from '@/lib/types';

interface CustomDomainsPanelProps {
  lang: Language;
  site: SiteProject;
  onSiteUpdated: (updated: SiteProject) => void;
  onNotify: (message: string) => void;
  getAuthHeaders?: () => Promise<Record<string, string>>;
}

export function CustomDomainsPanel({
  lang,
  site,
  onSiteUpdated,
  onNotify,
  getAuthHeaders,
}: CustomDomainsPanelProps) {
  const [hostnameInput, setHostnameInput] = useState('');
  const [selectedCnameTarget, setSelectedCnameTarget] = useState<AllowedCustomCnameTarget>(
    DEFAULT_CUSTOM_CNAME_TARGET
  );
  const [adding, setAdding] = useState(false);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [updatingTargetId, setUpdatingTargetId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const domains = site.customDomains ?? [];

  const resolveRequestHeaders = async (includeJsonContentType = true) => {
    const authHeaders = getAuthHeaders ? await getAuthHeaders() : {};
    return buildAuthorizedHeaders(
      authHeaders,
      includeJsonContentType ? { 'Content-Type': 'application/json' } : undefined
    );
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1600);
    } catch {
      // ignore clipboard denial
    }
  };

  const handleAddDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hostnameInput.trim()) return;
    setErrorMsg(null);
    setAdding(true);
    try {
      const headers = await resolveRequestHeaders(true);
      const res = await fetch(`/api/sites/${encodeURIComponent(site.id)}/domains`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          hostname: hostnameInput.trim(),
          cnameTarget: selectedCnameTarget,
        }),
      });
      const data = (await res.json()) as {
        site?: SiteProject;
        domain?: CustomDomainRecord;
        error?: string;
      };
      if (!res.ok || !data.site) {
        setErrorMsg(data.error ?? 'Gagal menambahkan domain kustom.');
        return;
      }
      onSiteUpdated(data.site);
      setHostnameInput('');
      onNotify(
        lang === 'id'
          ? `Domain ${data.domain?.hostname} ditambahkan (Target CNAME: ${data.domain?.cnameTarget}). Pasang catatan TXT & CNAME lalu klik Verifikasi DNS.`
          : `Domain ${data.domain?.hostname} added (CNAME Target: ${data.domain?.cnameTarget}). Configure TXT & CNAME records then verify DNS.`
      );
    } catch {
      setErrorMsg(
        lang === 'id'
          ? 'Gagal terhubung ke server saat menambahkan custom domain.'
          : 'Failed to reach server while adding custom domain.'
      );
    } finally {
      setAdding(false);
    }
  };

  const handleChangeDomainCnameTarget = async (
    domainId: string,
    cnameTarget: AllowedCustomCnameTarget
  ) => {
    setErrorMsg(null);
    setUpdatingTargetId(domainId);
    try {
      const headers = await resolveRequestHeaders(true);
      const res = await fetch(`/api/sites/${encodeURIComponent(site.id)}/domains`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          domainId,
          action: 'set_cname_target',
          cnameTarget,
        }),
      });
      const data = (await res.json()) as {
        site?: SiteProject;
        error?: string;
      };
      if (!res.ok || !data.site) {
        setErrorMsg(data.error ?? 'Gagal memperbarui target CNAME.');
        return;
      }
      onSiteUpdated(data.site);
      onNotify(
        lang === 'id'
          ? `Target CNAME diperbarui ke ${cnameTarget}.`
          : `CNAME target updated to ${cnameTarget}.`
      );
    } catch {
      setErrorMsg(
        lang === 'id'
          ? 'Gagal terhubung ke server saat memperbarui target CNAME.'
          : 'Failed to reach server while updating CNAME target.'
      );
    } finally {
      setUpdatingTargetId(null);
    }
  };

  const handleVerifyDomain = async (domainId: string) => {
    setErrorMsg(null);
    setVerifyingId(domainId);
    try {
      const headers = await resolveRequestHeaders(true);
      const res = await fetch(`/api/sites/${encodeURIComponent(site.id)}/domains`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ domainId, action: 'verify' }),
      });
      const data = (await res.json()) as {
        site?: SiteProject;
        verification?: { status: string; message: string };
        error?: string;
      };
      if (!res.ok || !data.site) {
        setErrorMsg(data.error ?? 'Gagal memeriksa DNS.');
        return;
      }
      onSiteUpdated(data.site);
      if (data.verification?.message) {
        onNotify(data.verification.message);
      }
    } catch {
      setErrorMsg(
        lang === 'id'
          ? 'Gagal terhubung ke server saat memeriksa DNS.'
          : 'Failed to reach server while verifying DNS.'
      );
    } finally {
      setVerifyingId(null);
    }
  };

  const handleSetPrimary = async (domainId: string) => {
    setErrorMsg(null);
    try {
      const headers = await resolveRequestHeaders(true);
      const res = await fetch(`/api/sites/${encodeURIComponent(site.id)}/domains`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ domainId, action: 'set_primary' }),
      });
      const data = (await res.json()) as { site?: SiteProject; error?: string };
      if (!res.ok || !data.site) {
        setErrorMsg(data.error ?? 'Gagal mengatur domain utama.');
        return;
      }
      onSiteUpdated(data.site);
      onNotify(lang === 'id' ? 'Domain kustom utama diperbarui.' : 'Primary custom domain updated.');
    } catch {
      setErrorMsg(
        lang === 'id'
          ? 'Gagal terhubung ke server saat mengatur domain utama.'
          : 'Failed to reach server while setting primary domain.'
      );
    }
  };

  const handleRemoveDomain = async (domainId: string) => {
    setErrorMsg(null);
    try {
      const headers = await resolveRequestHeaders(false);
      const res = await fetch(
        `/api/sites/${encodeURIComponent(site.id)}/domains?domainId=${encodeURIComponent(domainId)}`,
        {
          method: 'DELETE',
          headers,
        }
      );
      const data = (await res.json()) as { site?: SiteProject; error?: string };
      if (!res.ok || !data.site) {
        setErrorMsg(data.error ?? 'Gagal menghapus domain kustom.');
        return;
      }
      onSiteUpdated(data.site);
      onNotify(lang === 'id' ? 'Domain kustom dihapus.' : 'Custom domain removed.');
    } catch {
      setErrorMsg(
        lang === 'id'
          ? 'Gagal terhubung ke server saat menghapus domain kustom.'
          : 'Failed to reach server while removing custom domain.'
      );
    }
  };

  return (
    <div className="p-6 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-5">
      <div>
        <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Globe className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <span>
            {lang === 'id'
              ? 'Custom Domain & Custom Subdomain (CNAME + TXT DoH)'
              : 'Custom Domains & Custom Subdomains (CNAME + TXT DoH)'}
          </span>
        </h3>
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          {lang === 'id'
            ? `Hubungkan domain utama (apex seperti brandkamu.id) maupun custom subdomain (seperti toko.brandkamu.id) melalui gateway CNAME terisolasi ${DEFAULT_CUSTOM_CNAME_TARGET} untuk melindungi reputasi domain utama ekosistem — verifikasi otomatis mengecek record TXT & CNAME via Cloudflare DNS-over-HTTPS.`
            : `Connect either a root/apex domain (brand.id) or any custom subdomain (shop.brand.id) through the isolated CNAME gateway ${DEFAULT_CUSTOM_CNAME_TARGET} — verification checks TXT & CNAME live via Cloudflare DNS-over-HTTPS.`}
        </p>
      </div>

      {/* Add Domain Form */}
      <form onSubmit={handleAddDomain} className="flex flex-col lg:flex-row gap-2.5">
        <input
          type="text"
          value={hostnameInput}
          onChange={(e) => setHostnameInput(e.target.value)}
          placeholder={
            lang === 'id'
              ? 'Contoh: toko.brandkamu.id atau brandkamu.com'
              : 'e.g. shop.yourbrand.com or yourbrand.com'
          }
          className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
        />
        {CUSTOM_CNAME_TARGET_OPTIONS.length > 1 ? (
          <select
            aria-label={lang === 'id' ? 'Target Gateway CNAME' : 'CNAME Gateway Target'}
            value={selectedCnameTarget}
            onChange={(e) => setSelectedCnameTarget(e.target.value as AllowedCustomCnameTarget)}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer"
          >
            {CUSTOM_CNAME_TARGET_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {lang === 'id' ? opt.labelId : opt.labelEn}
              </option>
            ))}
          </select>
        ) : (
          <div
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs font-mono text-slate-700 dark:text-slate-300 shrink-0"
            title={lang === 'id' ? 'Target CNAME Resmi Terisolasi' : 'Official Isolated CNAME Target'}
          >
            <span className="text-[10px] uppercase text-slate-400">CNAME:</span>
            <span className="font-semibold text-slate-900 dark:text-white">
              {DEFAULT_CUSTOM_CNAME_TARGET}
            </span>
          </div>
        )}
        <button
          type="submit"
          disabled={adding || !hostnameInput.trim()}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          {adding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
          <span>{lang === 'id' ? 'Tambah Domain' : 'Add Domain'}</span>
        </button>
      </form>

      {errorMsg && (
        <div
          role="alert"
          className="p-3 rounded-lg border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300"
        >
          {errorMsg}
        </div>
      )}

      {/* Domain Records List */}
      {domains.length === 0 ? (
        <div className="p-4 rounded-lg border border-dashed border-slate-300 dark:border-[#2A303E] text-xs text-slate-500 dark:text-slate-400">
          {lang === 'id'
            ? `Belum ada custom domain terhubung. Situs ini saat ini aktif di subdomain bawaan https://${site.hostname}.`
            : `No custom domains connected yet. This site currently runs on https://${site.hostname}.`}
        </div>
      ) : (
        <div className="space-y-4">
          {domains.map((dom) => {
            const isVerifying = verifyingId === dom.id;
            const statusColor =
              dom.status === 'verified'
                ? 'text-emerald-700 dark:text-emerald-400'
                : dom.status === 'error'
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-amber-700 dark:text-amber-400';

            return (
              <div
                key={dom.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11] space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                        {dom.hostname}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        · {dom.isSubdomain ? 'Custom Subdomain' : 'Root / Apex Domain'}
                      </span>
                      {dom.isPrimary && (
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                          <Star className="w-3 h-3" /> Utama
                        </span>
                      )}
                    </div>
                    <div className={`mt-1 inline-flex items-center gap-1.5 text-xs font-medium ${statusColor}`}>
                      {dom.status === 'verified' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : dom.status === 'error' ? (
                        <XCircle className="w-3.5 h-3.5" />
                      ) : (
                        <Clock className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {dom.status === 'verified'
                          ? lang === 'id'
                            ? 'DNS Terverifikasi (Siap Edge Routing)'
                            : 'DNS Verified (Edge Ready)'
                          : dom.status === 'error'
                            ? lang === 'id'
                              ? 'Belum Cocok — Periksa Record DNS'
                              : 'Mismatch — Check DNS Records'
                            : lang === 'id'
                              ? 'Menunggu Konfigurasi DNS'
                              : 'Pending DNS Setup'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isVerifying}
                      onClick={() => void handleVerifyDomain(dom.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                    >
                      {isVerifying ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3.5 h-3.5" />
                      )}
                      <span>{lang === 'id' ? 'Verifikasi DNS (DoH)' : 'Verify DNS (DoH)'}</span>
                    </button>

                    {dom.status === 'verified' && !dom.isPrimary && (
                      <button
                        type="button"
                        onClick={() => void handleSetPrimary(dom.id)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1E2330] cursor-pointer"
                      >
                        {lang === 'id' ? 'Jadikan Utama' : 'Set Primary'}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleRemoveDomain(dom.id)}
                      aria-label={`Hapus ${dom.hostname}`}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* DNS Instructions Table */}
                <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-[#232732] text-[11px] font-mono text-slate-500">
                        <th className="py-2 px-3">Tipe</th>
                        <th className="py-2 px-3">Host / Name</th>
                        <th className="py-2 px-3">Target / Value</th>
                        <th className="py-2 px-3 text-right">Salin</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-[#232732] font-mono text-[11px]">
                      <tr>
                        <td className="py-2 px-3 font-bold text-blue-600 dark:text-blue-400">
                          {dom.isSubdomain ? 'CNAME' : 'CNAME / ALIAS'}
                        </td>
                        <td className="py-2 px-3 text-slate-800 dark:text-slate-200">
                          {dom.hostname}
                        </td>
                        <td className="py-2 px-3 text-slate-700 dark:text-slate-300">
                          {CUSTOM_CNAME_TARGET_OPTIONS.length > 1 ? (
                            <select
                              aria-label={`Target CNAME untuk ${dom.hostname}`}
                              disabled={updatingTargetId === dom.id}
                              value={dom.cnameTarget || DEFAULT_CUSTOM_CNAME_TARGET}
                              onChange={(e) =>
                                void handleChangeDomainCnameTarget(
                                  dom.id,
                                  e.target.value as AllowedCustomCnameTarget
                                )
                              }
                              className="px-2 py-1 rounded border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-[11px] font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-600 cursor-pointer"
                            >
                              {CUSTOM_CNAME_TARGET_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.value}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="font-mono font-semibold text-slate-900 dark:text-white">
                              {DEFAULT_CUSTOM_CNAME_TARGET}
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              void copyText(
                                `cn_${dom.id}`,
                                CUSTOM_CNAME_TARGET_OPTIONS.length > 1
                                  ? dom.cnameTarget
                                  : DEFAULT_CUSTOM_CNAME_TARGET
                              )
                            }
                            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-[#1E2330] cursor-pointer"
                            aria-label="Salin target CNAME"
                          >
                            {copiedKey === `cn_${dom.id}` ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 font-bold text-emerald-600 dark:text-emerald-400">
                          TXT
                        </td>
                        <td className="py-2 px-3 text-slate-800 dark:text-slate-200 break-all">
                          {dom.txtHost}
                        </td>
                        <td className="py-2 px-3 text-slate-700 dark:text-slate-300 break-all">
                          {dom.verificationToken}
                        </td>
                        <td className="py-2 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => void copyText(`txt_${dom.id}`, dom.verificationToken)}
                            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-[#1E2330] cursor-pointer"
                            aria-label="Salin nilai TXT"
                          >
                            {copiedKey === `txt_${dom.id}` ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Live DNS Snapshot & Cloudflare for SaaS SSL Status from last DoH Check */}
                {dom.dnsSnapshot && (
                  <div className="p-2.5 rounded-lg bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] font-mono text-[11px] text-slate-600 dark:text-slate-400 space-y-1.5 tabular-nums">
                    <div>
                      TXT Match:{' '}
                      <strong className={dom.txtVerified ? 'text-emerald-600' : 'text-amber-600'}>
                        {dom.txtVerified ? 'YA' : 'BELUM'}
                      </strong>{' '}
                      · CNAME Match:{' '}
                      <strong className={dom.cnameVerified ? 'text-emerald-600' : 'text-amber-600'}>
                        {dom.cnameVerified ? 'YA' : 'BELUM'}
                      </strong>{' '}
                      · A Records:{' '}
                      <strong>{dom.dnsSnapshot.aRecords.length}</strong>
                    </div>
                    {dom.status === 'verified' && (
                      <div className="text-slate-500 dark:text-slate-400">
                        Cloudflare SSL (HTTP Validation · TLS 1.2+):{' '}
                        <strong
                          className={
                            dom.cloudflareSslStatus === 'active'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : dom.cloudflareSslStatus === 'error'
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-blue-600 dark:text-blue-400'
                          }
                        >
                          {dom.cloudflareSslStatus === 'active'
                            ? lang === 'id'
                              ? 'AKTIF (Active)'
                              : 'ACTIVE'
                            : dom.cloudflareSslStatus === 'unconfigured' || !dom.cloudflareSslStatus
                              ? lang === 'id'
                                ? 'KV ROUTING AKTIF (Siap Sinkron CF_SAAS_API_TOKEN)'
                                : 'KV ROUTING READY (Awaiting CF_SAAS_API_TOKEN)'
                              : dom.cloudflareSslStatus.toUpperCase()}
                        </strong>
                        {dom.cloudflareHostnameStatus &&
                          dom.cloudflareHostnameStatus !== 'unconfigured' && (
                            <>
                              {' '}
                              · Hostname:{' '}
                              <strong>{dom.cloudflareHostnameStatus.toUpperCase()}</strong>
                            </>
                          )}
                      </div>
                    )}
                    {dom.cloudflareSslError && (
                      <div className="text-amber-700 dark:text-amber-400">
                        SSL Diagnostics: {dom.cloudflareSslError}
                      </div>
                    )}
                    {dom.lastError && (
                      <div className="text-amber-700 dark:text-amber-400">
                        {dom.lastError}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
