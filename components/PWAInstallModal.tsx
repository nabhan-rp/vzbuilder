'use client';

import { useState } from 'react';
import {
  CheckCircle2,
  Download,
  Globe,
  Laptop,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import type { PwaPlatformKind } from '@/lib/pwaManifest';
import { getPortalBrandMeta } from '@/lib/serviceBrand';
import type { Language, PortalHost } from '@/lib/types';
import { useOnlineStatus } from '@/lib/usePWAInstall';

type GuideTabId = 'android_chromium' | 'ios_safari' | 'macos_safari' | 'firefox_android' | 'desktop_chromium';

function resolveDefaultGuideTab(platform: PwaPlatformKind): GuideTabId {
  if (platform === 'ios_safari' || platform === 'ipados_safari') return 'ios_safari';
  if (platform === 'macos_safari') return 'macos_safari';
  if (platform === 'android_firefox') return 'firefox_android';
  if (platform === 'chromium_android') return 'android_chromium';
  return 'desktop_chromium';
}

interface PWAInstallModalProps {
  isOpen: boolean;
  lang: Language;
  activeHost: PortalHost;
  platform: PwaPlatformKind;
  isInstallable: boolean;
  isInstalled: boolean;
  onTriggerNativeInstall: () => Promise<boolean>;
  onClose: () => void;
}

export function PWAInstallModal({
  isOpen,
  lang,
  activeHost,
  platform,
  isInstallable,
  isInstalled,
  onTriggerNativeInstall,
  onClose,
}: PWAInstallModalProps) {
  const [selectedTab, setSelectedTab] = useState<GuideTabId>(() =>
    resolveDefaultGuideTab(platform)
  );
  const [installing, setInstalling] = useState(false);

  if (!isOpen) return null;

  const brand = getPortalBrandMeta(activeHost);
  const iconUrl = brand.logoPath;

  const tabs: Array<{ id: GuideTabId; label: string }> = [
    { id: 'android_chromium', label: 'Android (Chrome/Edge)' },
    { id: 'ios_safari', label: 'iPhone / iPad (Safari)' },
    { id: 'macos_safari', label: 'macOS Safari' },
    { id: 'firefox_android', label: 'Firefox Android' },
    { id: 'desktop_chromium', label: 'Windows / Linux / Mac' },
  ];

  const handleNativeInstall = async () => {
    setInstalling(true);
    try {
      const accepted = await onTriggerNativeInstall();
      if (accepted) {
        onClose();
      }
    } finally {
      setInstalling(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-modal-title"
      data-testid="pwa-install-modal"
    >
      <div className="w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-4 sm:px-5 py-4 border-b border-slate-200 dark:border-[#232732] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={iconUrl}
              alt={brand.brandName}
              width={44}
              height={44}
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-xl shrink-0 ring-1 ring-black/10 dark:ring-white/10"
            />
            <div className="min-w-0">
              <h2
                id="pwa-install-modal-title"
                className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate"
              >
                {lang === 'id'
                  ? `Install Aplikasi ${brand.brandName}`
                  : `Install ${brand.brandName} App`}
              </h2>
              <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {activeHost} · PWA Multi-OS &amp; Multi-Browser
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'id' ? 'Tutup panduan instalasi' : 'Close install guide'}
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1A1F2B] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto pb-safe">
          {isInstalled ? (
            <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 flex items-center gap-3 text-xs text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>
                {lang === 'id'
                  ? 'Aplikasi ini sudah berjalan dalam mode PWA Standalone di perangkat Anda.'
                  : 'This app is already running in Standalone PWA mode on your device.'}
              </span>
            </div>
          ) : isInstallable ? (
            <div className="p-3.5 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-700 dark:text-slate-200">
                <p className="font-semibold text-slate-900 dark:text-white">
                  {lang === 'id'
                    ? 'Instalasi 1-Klik Tersedia di Browser Ini'
                    : '1-Click Install Available on This Browser'}
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                  {lang === 'id'
                    ? `Buka ${brand.brandName} tanpa address bar dengan pengalaman layar penuh & safe-area mobile.`
                    : `Launch ${brand.brandName} in standalone full-screen mode with native mobile feel.`}
                </p>
              </div>
              <button
                type="button"
                disabled={installing}
                onClick={() => void handleNativeInstall()}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>
                  {installing
                    ? lang === 'id'
                      ? 'Memasang...'
                      : 'Installing...'
                    : lang === 'id'
                      ? 'Install Sekarang'
                      : 'Install Now'}
                </span>
              </button>
            </div>
          ) : (
            <div className="p-3 rounded-xl border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-600 dark:text-slate-300">
              {lang === 'id'
                ? `Identitas aplikasi otomatis mengikuti portal aktif (${activeHost}). Pilih OS & browser Anda di bawah untuk menambahkan ke layar utama atau Dock.`
                : `App identity follows the active portal (${activeHost}). Choose your OS & browser below to add to your Home Screen or Dock.`}
            </div>
          )}

          {/* Platform Tabs */}
          <div
            role="tablist"
            aria-label="Panduan Instalasi Multi-OS"
            className="flex flex-wrap gap-1.5"
          >
            {tabs.map((tab) => {
              const active = selectedTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedTab(tab.id)}
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                    active
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#0F1218] text-slate-700 dark:text-slate-300 hover:border-blue-500'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Step-by-step guide per OS/Browser */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0F1218] space-y-3 text-xs">
            {selectedTab === 'android_chromium' && (
              <>
                <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                  <Smartphone className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>Android — Chrome, Edge, Brave, Opera, Samsung Internet</span>
                </div>
                <ol className="space-y-2 text-slate-700 dark:text-slate-300 list-decimal pl-4">
                  <li>
                    {lang === 'id' ? (
                      <>
                        Buka <span className="font-mono text-blue-600 dark:text-blue-400">https://{activeHost}</span> di Chrome/Edge Android.
                      </>
                    ) : (
                      <>
                        Open <span className="font-mono text-blue-600 dark:text-blue-400">https://{activeHost}</span> in Android Chrome/Edge.
                      </>
                    )}
                  </li>
                  <li>
                    {lang === 'id' ? (
                      <>
                        Ketuk ikon menu <MoreVertical className="w-3.5 h-3.5 inline mx-0.5" /> di pojok kanan atas browser.
                      </>
                    ) : (
                      <>
                        Tap the menu icon <MoreVertical className="w-3.5 h-3.5 inline mx-0.5" /> at the top-right corner.
                      </>
                    )}
                  </li>
                  <li>
                    {lang === 'id' ? (
                      <>
                        Pilih <strong>&ldquo;Install app&rdquo;</strong> atau <strong>&ldquo;Tambahkan ke layar utama&rdquo;</strong>, lalu konfirmasi <strong>Install</strong>.
                      </>
                    ) : (
                      <>
                        Tap <strong>&ldquo;Install app&rdquo;</strong> or <strong>&ldquo;Add to Home screen&rdquo;</strong> and confirm <strong>Install</strong>.
                      </>
                    )}
                  </li>
                </ol>
              </>
            )}

            {selectedTab === 'ios_safari' && (
              <>
                <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                  <Share className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>iOS &amp; iPadOS — Safari (iPhone / iPad)</span>
                </div>
                <ol className="space-y-2 text-slate-700 dark:text-slate-300 list-decimal pl-4">
                  <li>
                    {lang === 'id' ? (
                      <>
                        Pastikan Anda membuka <span className="font-mono text-blue-600 dark:text-blue-400">https://{activeHost}</span> menggunakan browser <strong>Safari</strong>.
                      </>
                    ) : (
                      <>
                        Open <span className="font-mono text-blue-600 dark:text-blue-400">https://{activeHost}</span> in Apple <strong>Safari</strong>.
                      </>
                    )}
                  </li>
                  <li>
                    {lang === 'id' ? (
                      <>
                        Ketuk tombol <strong>Bagikan (Share)</strong> <Share className="w-3.5 h-3.5 inline mx-0.5" /> di bilah bawah iPhone atau bilah atas iPad.
                      </>
                    ) : (
                      <>
                        Tap the <strong>Share</strong> button <Share className="w-3.5 h-3.5 inline mx-0.5" /> in the Safari toolbar.
                      </>
                    )}
                  </li>
                  <li>
                    {lang === 'id' ? (
                      <>
                        Gulir ke bawah dan pilih <strong>&ldquo;Tambah ke Layar Utama&rdquo;</strong> <PlusSquare className="w-3.5 h-3.5 inline mx-0.5" /> (Add to Home Screen), lalu ketuk <strong>Tambah</strong>.
                      </>
                    ) : (
                      <>
                        Scroll down and tap <strong>&ldquo;Add to Home Screen&rdquo;</strong> <PlusSquare className="w-3.5 h-3.5 inline mx-0.5" />, then tap <strong>Add</strong>.
                      </>
                    )}
                  </li>
                </ol>
              </>
            )}

            {selectedTab === 'macos_safari' && (
              <>
                <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                  <Laptop className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>macOS Sonoma / Sequoia — Safari</span>
                </div>
                <ol className="space-y-2 text-slate-700 dark:text-slate-300 list-decimal pl-4">
                  <li>
                    {lang === 'id'
                      ? 'Klik tombol Share di bilah alamat Safari atau buka menu File di bar atas macOS.'
                      : 'Click the Share button in the Safari address bar or open the File menu.'}
                  </li>
                  <li>
                    {lang === 'id' ? (
                      <>
                        Pilih <strong>&ldquo;Add to Dock...&rdquo;</strong> (Tambahkan ke Dock) lalu klik <strong>Add</strong>.
                      </>
                    ) : (
                      <>
                        Select <strong>&ldquo;Add to Dock...&rdquo;</strong> and confirm <strong>Add</strong>.
                      </>
                    )}
                  </li>
                </ol>
              </>
            )}

            {selectedTab === 'firefox_android' && (
              <>
                <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                  <Globe className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>Android — Mozilla Firefox</span>
                </div>
                <ol className="space-y-2 text-slate-700 dark:text-slate-300 list-decimal pl-4">
                  <li>
                    {lang === 'id' ? (
                      <>
                        Ketuk tombol menu <MoreVertical className="w-3.5 h-3.5 inline mx-0.5" /> di kanan bilah alamat Firefox.
                      </>
                    ) : (
                      <>
                        Tap the menu button <MoreVertical className="w-3.5 h-3.5 inline mx-0.5" /> next to the Firefox address bar.
                      </>
                    )}
                  </li>
                  <li>
                    {lang === 'id' ? (
                      <>
                        Pilih <strong>&ldquo;Install&rdquo;</strong> atau <strong>&ldquo;Add to Home screen&rdquo;</strong> untuk menjalankan dalam mode aplikasi mandiri.
                      </>
                    ) : (
                      <>
                        Tap <strong>&ldquo;Install&rdquo;</strong> or <strong>&ldquo;Add to Home screen&rdquo;</strong> to launch in standalone app mode.
                      </>
                    )}
                  </li>
                </ol>
              </>
            )}

            {selectedTab === 'desktop_chromium' && (
              <>
                <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                  <Laptop className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>Windows / Linux / macOS — Chrome, Edge, Brave, Arc</span>
                </div>
                <ol className="space-y-2 text-slate-700 dark:text-slate-300 list-decimal pl-4">
                  <li>
                    {lang === 'id' ? (
                      <>
                        Klik ikon <strong>Install</strong> (<Download className="w-3.5 h-3.5 inline mx-0.5" />) di sisi kanan kolom URL browser.
                      </>
                    ) : (
                      <>
                        Click the <strong>Install</strong> icon (<Download className="w-3.5 h-3.5 inline mx-0.5" />) on the right side of the browser address bar.
                      </>
                    )}
                  </li>
                  <li>
                    {lang === 'id' ? (
                      <>
                        Atau buka Menu Browser → <strong>Cast, save, and share</strong> → <strong>Install page as app</strong>.
                      </>
                    ) : (
                      <>
                        Or open the Browser Menu → <strong>Cast, save, and share</strong> → <strong>Install page as app</strong>.
                      </>
                    )}
                  </li>
                </ol>
              </>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 pt-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
            <span>Manifest: /api/pwa-manifest?portal={brand.service}</span>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-[#232938] text-white font-sans text-xs font-semibold cursor-pointer"
            >
              {lang === 'id' ? 'Tutup' : 'Close'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function OfflineIndicator({ lang }: { lang: Language }) {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 lg:bottom-5 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>
        {lang === 'id'
          ? 'Mode Offline — Menampilkan data tersimpan sementara.'
          : 'Offline Mode — Showing cached shell data.'}
      </span>
    </div>
  );
}
