'use client';

import {
  CheckCircle2,
  Clock,
  Megaphone,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { buildSandboxedAdSrcDoc } from '@/lib/codeValidator';
import { DEFAULT_ADS_CONFIG } from '@/lib/templates';
import type {
  AdSlotPlacement,
  Language,
  SiteAdSlot,
  SiteAdsConfig,
  SiteProject,
} from '@/lib/types';

interface SiteAdsPanelProps {
  lang: Language;
  site: SiteProject;
  onUpdateAdsConfig: (nextConfig: SiteAdsConfig) => void;
  onSaveNow: () => void;
}

const PLACEMENTS: Array<{
  value: AdSlotPlacement;
  labelId: string;
  labelEn: string;
}> = [
  { value: 'header_banner', labelId: 'Banner Header Atas', labelEn: 'Top Header Banner' },
  { value: 'in_content', labelId: 'Antar Seksi Konten', labelEn: 'In-Content Between Sections' },
  { value: 'post_footer', labelId: 'Bawah Artikel / Katalog', labelEn: 'Below Article / Catalog' },
  { value: 'bottom_banner', labelId: 'Banner Footer Bawah', labelEn: 'Bottom Footer Banner' },
];

export function SiteAdsPanel({
  lang,
  site,
  onUpdateAdsConfig,
  onSaveNow,
}: SiteAdsPanelProps) {
  const ads: SiteAdsConfig = {
    ...DEFAULT_ADS_CONFIG,
    ...(site.adsConfig ?? {}),
    slots: site.adsConfig?.slots ?? [],
  };

  const handleAddExternalSlot = () => {
    const idx = ads.slots.length + 1;
    const randPart =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().slice(0, 8)
        : `slot${idx}`;
    const nextSlot: SiteAdSlot = {
      id: `ad_${randPart}`,
      label: `Slot Iklan Eksternal #${idx}`,
      placement: idx === 1 ? 'header_banner' : 'in_content',
      provider: 'external',
      enabled: true,
      maxHeightPx: 120,
      codeHtml: `<div style="font-family:system-ui,sans-serif;border:1px dashed #94a3b8;border-radius:10px;padding:16px;text-align:center;background:#f8fafc;color:#334155;">\n  <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:#64748b;">Slot Sponsor Eksternal</div>\n  <strong style="display:block;margin-top:4px;font-size:14px;">Tempel kode Google AdSense / Ezoic / Banner di sini</strong>\n</div>`,
    };
    onUpdateAdsConfig({
      ...ads,
      enabled: true,
      slots: [...ads.slots, nextSlot],
    });
  };

  const updateSlot = (slotId: string, patch: Partial<SiteAdSlot>) => {
    onUpdateAdsConfig({
      ...ads,
      slots: ads.slots.map((s) => (s.id === slotId ? { ...s, ...patch } : s)),
    });
  };

  const removeSlot = (slotId: string) => {
    onUpdateAdsConfig({
      ...ads,
      slots: ads.slots.filter((s) => s.id !== slotId),
    });
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>
              {lang === 'id'
                ? `Monetisasi & Slot Iklan Terisolasi (${site.hostname})`
                : `Monetization & Sandboxed Ad Slots (${site.hostname})`}
            </span>
          </h3>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            {lang === 'id'
              ? 'Sisipkan jaringan iklan eksternal (AdSense, Ezoic, sponsor mandiri) di dalam iframe sandbox terisolasi, atau daftar lebih awal ke jaringan native ads.vz.gay.'
              : 'Embed external ad networks (AdSense, Ezoic, direct sponsors) strictly inside sandboxed iframes, or join the upcoming ads.vz.gay native network waitlist.'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            role="switch"
            aria-checked={ads.enabled}
            onClick={() => onUpdateAdsConfig({ ...ads, enabled: !ads.enabled })}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border ${
              ads.enabled
                ? 'border-emerald-600 bg-emerald-600 text-white'
                : 'border-slate-300 dark:border-[#2A303E] text-slate-700 dark:text-slate-300'
            }`}
          >
            {ads.enabled
              ? lang === 'id'
                ? 'Monetisasi Aktif'
                : 'Monetization On'
              : lang === 'id'
                ? 'Aktifkan Monetisasi'
                : 'Enable Monetization'}
          </button>

          <button
            type="button"
            onClick={onSaveNow}
            className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
          >
            {lang === 'id' ? 'Simpan Slot Iklan' : 'Save Ad Slots'}
          </button>
        </div>
      </div>

      {/* Native ads.vz.gay Coming Soon Card */}
      <div className="p-5 rounded-xl border border-blue-200 dark:border-blue-900/50 bg-blue-50/50 dark:bg-blue-950/20 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Jaringan Iklan Internal — <span className="font-mono text-blue-600 dark:text-blue-400">ads.vz.gay</span>
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-amber-700 dark:text-amber-400">
              <Clock className="w-3 h-3" /> Coming Soon
            </span>
          </div>
          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed max-w-2xl">
            {lang === 'id'
              ? 'Jaringan iklan ringan & ramah privasi khusus ekosistem vz.gay (tanpa pelacak pihak ketiga, bagi hasil langsung untuk pemilik blog, landing page, dan marketplace). Saat ini sedang dalam tahap pengembangan dan akan segera meluncur.'
              : 'Privacy-friendly native ad network built for the vz.gay ecosystem (zero third-party trackers, direct creator revenue share). Currently under development and launching soon.'}
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={ads.vzAdsWaitlistEnabled}
          onClick={() =>
            onUpdateAdsConfig({
              ...ads,
              vzAdsWaitlistEnabled: !ads.vzAdsWaitlistEnabled,
            })
          }
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            ads.vzAdsWaitlistEnabled
              ? 'bg-emerald-600 text-white'
              : 'bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white'
          }`}
        >
          {ads.vzAdsWaitlistEnabled && <CheckCircle2 className="w-3.5 h-3.5" />}
          <span>
            {ads.vzAdsWaitlistEnabled
              ? lang === 'id'
                ? 'Terdaftar Waitlist ads.vz.gay'
                : 'Joined ads.vz.gay Waitlist'
              : lang === 'id'
                ? 'Ikut Waitlist ads.vz.gay'
                : 'Join ads.vz.gay Waitlist'}
          </span>
        </button>
      </div>

      {/* External Sandboxed Ad Slots */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              {lang === 'id'
                ? `Slot Iklan Eksternal (${ads.slots.length})`
                : `External Ad Slots (${ads.slots.length})`}
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>
                {lang === 'id'
                  ? 'Semua skrip iklan dijalankan dalam iframe sandbox terisolasi (mencegah akses ke sesi login/cookie pengguna).'
                  : 'All external ad snippets execute inside isolated sandboxed iframes.'}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddExternalSlot}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-[#232938] hover:bg-blue-600 text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{lang === 'id' ? 'Tambah Slot Eksternal' : 'Add External Slot'}</span>
          </button>
        </div>

        {ads.slots.length === 0 ? (
          <div className="p-8 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] text-center text-xs text-slate-500 dark:text-slate-400">
            {lang === 'id'
              ? 'Belum ada slot iklan eksternal. Klik "Tambah Slot Eksternal" untuk menyisipkan Google AdSense, Ezoic, atau banner sponsor HTML.'
              : 'No external ad slots configured yet. Click "Add External Slot" to insert AdSense, Ezoic, or direct HTML banners.'}
          </div>
        ) : (
          <div className="space-y-4">
            {ads.slots.map((slot) => (
              <div
                key={slot.id}
                className="p-4 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-4"
              >
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                  <div className="md:col-span-4">
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      {lang === 'id' ? 'Nama Slot' : 'Slot Label'}
                    </label>
                    <input
                      type="text"
                      value={slot.label}
                      onChange={(e) => updateSlot(slot.id, { label: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="md:col-span-4">
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      {lang === 'id' ? 'Posisi Penempatan' : 'Placement'}
                    </label>
                    <select
                      value={slot.placement}
                      onChange={(e) =>
                        updateSlot(slot.id, {
                          placement: e.target.value as AdSlotPlacement,
                        })
                      }
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
                    >
                      {PLACEMENTS.map((p) => (
                        <option key={p.value} value={p.value}>
                          {lang === 'id' ? p.labelId : p.labelEn}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Max Height (px)
                    </label>
                    <input
                      type="number"
                      min={60}
                      max={600}
                      step={10}
                      value={slot.maxHeightPx}
                      onChange={(e) =>
                        updateSlot(slot.id, {
                          maxHeightPx: Math.max(60, Math.min(600, Number(e.target.value) || 120)),
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs font-mono text-slate-900 dark:text-white tabular-nums"
                    />
                  </div>
                  <div className="md:col-span-2 flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateSlot(slot.id, { enabled: !slot.enabled })}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        slot.enabled
                          ? 'bg-emerald-600 text-white'
                          : 'border border-slate-300 dark:border-[#2A303E] text-slate-500'
                      }`}
                    >
                      {slot.enabled ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeSlot(slot.id)}
                      aria-label={`Hapus ${slot.label}`}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      {lang === 'id'
                        ? 'Kode HTML / Skrip Iklan Eksternal'
                        : 'External Ad HTML / Script Snippet'}
                    </label>
                    <textarea
                      rows={5}
                      spellCheck={false}
                      value={slot.codeHtml}
                      onChange={(e) => updateSlot(slot.id, { codeHtml: e.target.value })}
                      className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#0F1218] text-slate-100 font-mono text-xs resize-y"
                    />
                  </div>
                  <div>
                    <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      {lang === 'id' ? 'Pratinjau Sandbox Slot' : 'Sandboxed Slot Preview'}
                    </span>
                    <iframe
                      title={`Pratinjau ${slot.label}`}
                      sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
                      srcDoc={buildSandboxedAdSrcDoc(slot.codeHtml, slot.maxHeightPx)}
                      style={{ height: `${Math.min(220, slot.maxHeightPx)}px` }}
                      className="w-full rounded-lg border border-slate-200 dark:border-[#232732] bg-[#FAFAFA]"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
