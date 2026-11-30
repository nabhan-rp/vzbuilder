'use client';

import { useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  Code2,
  Copy,
  CreditCard,
  ExternalLink,
  FileCheck2,
  Image as ImageIcon,
  MessageCircle,
  Plus,
  QrCode,
  Send,
  ShieldCheck,
  Sparkles,
  Store,
  Trash2,
  Truck,
  Upload,
} from 'lucide-react';
import {
  buildDefaultQrisSvgDataUri,
  buildExternalApiCheckoutPayload,
  buildWhatsappCheckoutUrl,
  EXTERNAL_PROVIDER_PRESETS,
  normalizeSitePaymentConfig,
  sanitizeExternalPaymentUrl,
  sanitizeWhatsappNumber,
  TRIPAY_AUTOMATED_CHANNEL_CATALOG,
} from '@/lib/paymentEngine';
import {
  buildDynamicQrisPayload,
  buildStandardStaticQrisPayload,
  buildWhatsappReminderMessage,
  calculateCheckoutDownPayment,
  computeMerchantFinancialSummary,
  verifyQrisCrc16,
  WHATSAPP_GATEWAY_PRESETS,
} from '@/lib/siteAddonsEngine';
import type {
  ExternalPaymentProviderPreset,
  Language,
  MerchantBankAccount,
  MerchantCheckoutFlowMode,
  MerchantPaymentChannelId,
  SiteMediaAsset,
  SitePaymentConfig,
  SiteProject,
  WhatsappGatewayProvider,
} from '@/lib/types';

interface SitePaymentPanelProps {
  lang: Language;
  site: SiteProject;
  media?: SiteMediaAsset[];
  onUpdatePaymentConfig: (nextConfig: SitePaymentConfig) => void;
  onSaveNow: (overrideConfig?: SitePaymentConfig) => void;
  onOpenMediaTab?: () => void;
  onNotify?: (msg: string) => void;
}

const FLOW_MODES: Array<{
  mode: MerchantCheckoutFlowMode;
  stepNum: string;
  titleId: string;
  titleEn: string;
  descId: string;
  descEn: string;
}> = [
  {
    mode: 'modal_assisted',
    stepNum: 'Opsi 1',
    titleId: 'Pilih Metode Bayar, Tampilkan Instruksi/QRIS, lalu Konfirmasi WhatsApp',
    titleEn: 'Select Payment Method, Show Instructions/QRIS, then Confirm via WhatsApp',
    descId:
      'Pembeli memilih metode pembayaran aktif di keranjang, melihat gambar QRIS Statis / nomor rekening / info COD, mengisi nama & alamat, lalu menekan tombol konfirmasi ke WhatsApp.',
    descEn:
      'Buyers pick an enabled payment method in the cart drawer, view QRIS/bank/COD details, enter buyer info, and confirm via WhatsApp.',
  },
  {
    mode: 'direct_redirect',
    stepNum: 'Opsi 2',
    titleId: 'Langsung Arahkan ke WhatsApp atau Tautan Pembayaran Eksternal / API',
    titleEn: 'Direct Redirect to WhatsApp or External Payment Link / API',
    descId:
      'Checkout instan 1-klik: menekan tombol checkout langsung membuka rincian pesanan di WhatsApp atau mengarahkan ke URL Payment Link / Endpoint API pilihan merchant.',
    descEn:
      '1-click instant checkout: clicking checkout immediately redirects to WhatsApp with the order summary or opens the configured external payment link / API.',
  },
  {
    mode: 'store_invoice_proof',
    stepNum: 'Opsi 3',
    titleId: 'Tampilkan Halaman Invoice Toko dengan Bukti Unggah Pembayaran',
    titleEn: 'Show Store Invoice Page with Proof of Payment Upload',
    descId:
      'Menerbitkan halaman Invoice Toko (INV-...) interaktif berisi rincian pesanan, instruksi bayar/QRIS, serta fitur unggah foto bukti transfer / nomor referensi sebelum pesanan selesai.',
    descEn:
      'Generates an interactive Store Invoice (INV-...) view with itemized breakdown, QRIS/bank instructions, and a proof-of-payment attachment form.',
  },
];

export function SitePaymentPanel({
  lang,
  site,
  media = [],
  onUpdatePaymentConfig,
  onSaveNow,
  onOpenMediaTab,
  onNotify,
}: SitePaymentPanelProps) {
  const config = normalizeSitePaymentConfig(site.paymentConfig, site);
  const [activeApiSimResult, setActiveApiSimResult] = useState<string | null>(null);
  const [copiedPayload, setCopiedPayload] = useState(false);

  const updateConfig = (next: SitePaymentConfig) => {
    onUpdatePaymentConfig(next);
  };

  const toggleMatrixChannel = (channelId: MerchantPaymentChannelId) => {
    if (channelId === 'vz_pay_tripay') {
      const nextWaitlist = !config.channels.vz_pay_tripay.waitlistJoined;
      updateConfig({
        ...config,
        channels: {
          ...config.channels,
          vz_pay_tripay: {
            ...config.channels.vz_pay_tripay,
            waitlistJoined: nextWaitlist,
            enabled: nextWaitlist,
          },
        },
      });
      return;
    }

    const curr = config.channels[channelId].enabled;
    updateConfig({
      ...config,
      channels: {
        ...config.channels,
        [channelId]: {
          ...config.channels[channelId],
          enabled: !curr,
        },
      },
    });
  };

  const handleAddBankAccount = () => {
    const idx = config.channels.bank_transfer.accounts.length + 1;
    const randPart =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().slice(0, 8)
        : `bank${idx}`;
    const newAcc: MerchantBankAccount = {
      id: `acc_${randPart}_${idx}`,
      providerType: 'bank',
      bankName: 'Bank Mandiri',
      accountNumber: '1300088990011',
      accountHolder: site.name,
      note: 'Transfer sesuai total tagihan',
    };
    updateConfig({
      ...config,
      channels: {
        ...config.channels,
        bank_transfer: {
          ...config.channels.bank_transfer,
          enabled: true,
          accounts: [...config.channels.bank_transfer.accounts, newAcc],
        },
      },
    });
  };

  const handleUpdateBankAccount = (id: string, patch: Partial<MerchantBankAccount>) => {
    updateConfig({
      ...config,
      channels: {
        ...config.channels,
        bank_transfer: {
          ...config.channels.bank_transfer,
          accounts: config.channels.bank_transfer.accounts.map((acc) =>
            acc.id === id ? { ...acc, ...patch } : acc
          ),
        },
      },
    });
  };

  const handleRemoveBankAccount = (id: string) => {
    updateConfig({
      ...config,
      channels: {
        ...config.channels,
        bank_transfer: {
          ...config.channels.bank_transfer,
          accounts: config.channels.bank_transfer.accounts.filter((acc) => acc.id !== id),
        },
      },
    });
  };

  const handleQrisFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify?.('Pilih file gambar QRIS yang valid (PNG, JPG, WebP).');
      return;
    }
    if (file.size > 1.5 * 1024 * 1024) {
      onNotify?.('Ukuran gambar QRIS maksimal 1.5 MB agar pemuatan keranjang tetap cepat.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (result.startsWith('data:image/')) {
        updateConfig({
          ...config,
          channels: {
            ...config.channels,
            qris_static: {
              ...config.channels.qris_static,
              enabled: true,
              qrisImageUrl: result,
            },
          },
        });
        onNotify?.('Gambar QRIS Statis berhasil dimuat ke konfigurasi pembayaran.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSelectExternalPreset = (presetId: ExternalPaymentProviderPreset) => {
    const found =
      EXTERNAL_PROVIDER_PRESETS.find((p) => p.id === presetId) ||
      EXTERNAL_PROVIDER_PRESETS[0];
    const isProd = config.channels.external_link.apiConfig.environment === 'production';
    updateConfig({
      ...config,
      channels: {
        ...config.channels,
        external_link: {
          ...config.channels.external_link,
          enabled: true,
          providerPreset: presetId,
          checkoutUrl:
            config.channels.external_link.checkoutUrl || found.placeholderUrl,
          buttonLabel:
            lang === 'id' ? found.defaultButtonLabelId : found.defaultButtonLabelEn,
          apiConfig: {
            ...config.channels.external_link.apiConfig,
            provider: found.apiProvider,
            apiEndpointUrl: isProd
              ? found.defaultProdEndpoint
              : found.defaultSandboxEndpoint,
            authHeaderName: found.defaultAuthHeader,
            paymentChannelCode: found.defaultChannelCode,
          },
        },
      },
    });
  };

  const toggleTripayChannel = (code: string) => {
    const current = config.channels.vz_pay_tripay.selectedTripayChannels;
    const exists = current.includes(code);
    const next = exists ? current.filter((c) => c !== code) : [...current, code];
    updateConfig({
      ...config,
      channels: {
        ...config.channels,
        vz_pay_tripay: {
          ...config.channels.vz_pay_tripay,
          selectedTripayChannels: next,
        },
      },
    });
  };

  const sampleItems =
    site.products.length > 0
      ? site.products.slice(0, 2).map((p) => ({
          sku: p.sku,
          name: p.name,
          priceIdr: p.priceIdr,
          qty: 1,
        }))
      : [
          {
            sku: 'ITEM-001',
            name: `Paket Unggulan ${site.name}`,
            priceIdr: 75000,
            qty: 1,
          },
        ];

  const apiPreview = buildExternalApiCheckoutPayload({
    config,
    siteHostname: site.hostname,
    siteName: site.name,
    invoiceNumber: `${config.invoicePrefix}-SAMPLE-01`,
    items: sampleItems,
    buyerName: 'Budi Santoso',
    buyerPhone: '6281234567890',
    buyerEmail: `pembeli@${site.hostname}`,
  });

  const waPreview = buildWhatsappCheckoutUrl({
    config,
    siteName: site.name,
    siteHostname: site.hostname,
    items: sampleItems,
    buyerName: 'Budi Santoso',
    buyerPhone: '081234567890',
    buyerAddress: 'Jl. Merdeka No. 10, Jakarta',
    buyerNote: 'Tolong dikemas rapi',
    selectedMethodLabel: 'QRIS Statis Toko',
    invoiceNumber: `${config.invoicePrefix}-SAMPLE-01`,
  });

  const qrisPreviewSrc =
    config.channels.qris_static.qrisImageUrl ||
    buildDefaultQrisSvgDataUri(
      config.channels.qris_static.merchantName || site.name,
      config.channels.qris_static.nmid || 'ID1026008899123'
    );

  const matrixItems: Array<{
    id: MerchantPaymentChannelId;
    title: string;
    subtitle: string;
    enabled: boolean;
    badgeText: string;
    isComingSoon?: boolean;
  }> = [
    {
      id: 'vz_pay_tripay',
      title: '1. VZ Pay (pay.vz.gay · Tripay)',
      subtitle: 'QRIS Dinamis, VA Bank & E-Wallet Otomatis',
      enabled: config.channels.vz_pay_tripay.waitlistJoined,
      badgeText: 'COMING SOON · TRIPAY PG',
      isComingSoon: true,
    },
    {
      id: 'qris_static',
      title: '2. QRIS Statis Milik Merchant',
      subtitle: config.channels.qris_static.merchantName || site.name,
      enabled: config.channels.qris_static.enabled,
      badgeText: config.channels.qris_static.enabled ? 'AKTIF' : 'NONAKTIF',
    },
    {
      id: 'bank_transfer',
      title: '3. Transfer Bank & E-Wallet Manual',
      subtitle: `${config.channels.bank_transfer.accounts.length} Rekening / Nomor Terdaftar`,
      enabled: config.channels.bank_transfer.enabled,
      badgeText: config.channels.bank_transfer.enabled ? 'AKTIF' : 'NONAKTIF',
    },
    {
      id: 'whatsapp_checkout',
      title: '4. Checkout via WhatsApp',
      subtitle: `+${config.channels.whatsapp_checkout.whatsappNumber || '628...'}`,
      enabled: config.channels.whatsapp_checkout.enabled,
      badgeText: config.channels.whatsapp_checkout.enabled ? 'AKTIF' : 'NONAKTIF',
    },
    {
      id: 'external_link',
      title: '5. Tautan Eksternal & API Client',
      subtitle: config.channels.external_link.apiConfig.apiEnabled
        ? `API ${config.channels.external_link.apiConfig.provider.toUpperCase()} (${config.channels.external_link.apiConfig.environment})`
        : `Link ${config.channels.external_link.providerPreset.toUpperCase()}`,
      enabled: config.channels.external_link.enabled,
      badgeText: config.channels.external_link.enabled ? 'AKTIF' : 'NONAKTIF',
    },
    {
      id: 'cod_pickup',
      title: '6. Bayar di Tempat (COD) / Pickup',
      subtitle: config.channels.cod_pickup.coverageArea || 'COD & Ambil di Toko',
      enabled: config.channels.cod_pickup.enabled,
      badgeText: config.channels.cod_pickup.enabled ? 'AKTIF' : 'NONAKTIF',
    },
  ];

  return (
    <div
      id="merchant-payment-config-section"
      className="max-w-5xl mx-auto space-y-6 pt-4 border-t border-slate-200 dark:border-[#232732]"
    >
      {/* Top Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white dark:bg-[#13161C] p-5 rounded-xl border border-slate-200 dark:border-[#232732]">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <CreditCard className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {lang === 'id'
                ? `Konfigurasi Pembayaran Mandiri Merchant & VZ Pay (${site.hostname})`
                : `Merchant Payment & Checkout Configuration (${site.hostname})`}
            </h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {lang === 'id'
              ? 'Atur matriks 6 kanal pembayaran (QRIS Statis, Rekening Bank/E-Wallet, WhatsApp Otomatis, Tautan/API Payment Gateway Eksternal, COD/Pickup, serta VZ Pay pay.vz.gay via Tripay) dan pilih 1 dari 3 mode alur checkout keranjang.'
              : 'Configure the 6-channel payment matrix, frontend API gateway integration, and choose 1 of 3 buyer checkout flow modes.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onSaveNow(config)}
          className="px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          {lang === 'id' ? 'Simpan Konfigurasi Pembayaran' : 'Save Payment Configuration'}
        </button>
      </div>

      {/* SECTION A: 6-CHANNEL ENABLE / DISABLE MATRIX */}
      <div className="p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              {lang === 'id'
                ? 'Matriks 6 Kanal Pembayaran (Enable / Disable)'
                : '6-Channel Payment Matrix (Enable / Disable)'}
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'id'
                ? 'Aktifkan atau nonaktifkan kanal pembayaran yang ditampilkan kepada pembeli di keranjang pesanan.'
                : 'Enable or disable payment channels presented to buyers in the storefront cart drawer.'}
            </p>
          </div>
          <span className="font-mono text-xs text-emerald-700 dark:text-emerald-400 font-semibold tabular-nums">
            {
              matrixItems.filter((m) => !m.isComingSoon && m.enabled).length
            }{' '}
            / 5 Kanal Mandiri Aktif
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {matrixItems.map((item) => (
            <div
              key={item.id}
              data-testid={`payment-matrix-card-${item.id}`}
              className={`p-3.5 rounded-xl border transition-colors flex flex-col justify-between gap-3 ${
                item.isComingSoon
                  ? 'border-blue-300 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20'
                  : item.enabled
                    ? 'border-emerald-500/80 dark:border-emerald-500/70 bg-emerald-50/30 dark:bg-emerald-950/20'
                    : 'border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11]'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-xs font-bold text-slate-900 dark:text-white">
                    {item.title}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate font-mono">
                  {item.subtitle}
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-[#232732]">
                <span
                  className={`font-mono text-[10px] font-bold uppercase ${
                    item.isComingSoon
                      ? 'text-blue-700 dark:text-blue-300'
                      : item.enabled
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {item.badgeText}
                </span>

                <button
                  type="button"
                  role="switch"
                  aria-checked={item.enabled}
                  aria-label={`Toggle ${item.title}`}
                  onClick={() => toggleMatrixChannel(item.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    item.isComingSoon
                      ? item.enabled
                        ? 'bg-blue-600 text-white'
                        : 'border border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300'
                      : item.enabled
                        ? 'bg-emerald-600 text-white'
                        : 'border border-slate-300 dark:border-[#2A303E] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {item.isComingSoon
                    ? item.enabled
                      ? 'Pre-Aktif (Waitlist)'
                      : 'Aktifkan Saat Rilis'
                    : item.enabled
                      ? 'Enabled (ON)'
                      : 'Disabled (OFF)'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* SECTION B: 3 BUYER CHECKOUT FLOW MODES */}
      <div className="p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-4">
        <div>
          <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            {lang === 'id'
              ? 'Mode Alur Checkout Pembeli di Keranjang Pesanan (3 Opsi Alur)'
              : 'Buyer Checkout Flow Mode in Cart Drawer (3 Flow Options)'}
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {lang === 'id'
              ? 'Pilih bagaimana laci keranjang pesanan memproses transaksi saat pembeli menekan tombol checkout.'
              : 'Choose how the storefront cart drawer processes orders when a buyer clicks checkout.'}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          {FLOW_MODES.map((item) => {
            const isSelected = config.checkoutFlowMode === item.mode;
            return (
              <button
                key={item.mode}
                type="button"
                data-testid={`checkout-flow-mode-${item.mode}`}
                onClick={() =>
                  updateConfig({
                    ...config,
                    checkoutFlowMode: item.mode,
                  })
                }
                className={`text-left p-4 rounded-xl border transition-all flex flex-col justify-between gap-3 cursor-pointer ${
                  isSelected
                    ? 'border-emerald-600 dark:border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/25 ring-1 ring-emerald-500/30'
                    : 'border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11] hover:border-slate-300 dark:hover:border-[#2E3446]'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold uppercase text-emerald-700 dark:text-emerald-400">
                      {item.stepNum}
                    </span>
                    {isSelected && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Dipilih
                      </span>
                    )}
                  </div>
                  <div className="font-display text-xs font-bold text-slate-900 dark:text-white leading-snug">
                    {lang === 'id' ? item.titleId : item.titleEn}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                    {lang === 'id' ? item.descId : item.descEn}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Mode-Specific Quick Controls */}
        <div className="pt-3 border-t border-slate-200 dark:border-[#232732] grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {lang === 'id' ? 'Prefiks Nomor Invoice Toko' : 'Store Invoice Prefix'}
            </label>
            <input
              type="text"
              value={config.invoicePrefix}
              onChange={(e) =>
                updateConfig({
                  ...config,
                  invoicePrefix: e.target.value.toUpperCase().replace(/[^A-Z0-9\-]/g, ''),
                })
              }
              placeholder="INV-TOKO"
              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white tabular-nums"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {lang === 'id'
                ? 'Target Redirect Instan (Jika Opsi 2 Aktif)'
                : 'Direct Redirect Target (For Option 2)'}
            </label>
            <select
              value={config.directRedirectTarget}
              onChange={(e) =>
                updateConfig({
                  ...config,
                  directRedirectTarget: e.target.value as SitePaymentConfig['directRedirectTarget'],
                })
              }
              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
            >
              <option value="whatsapp">WhatsApp Admin (Ringkasan Pesanan Otomatis)</option>
              <option value="external_link">Tautan Pembayaran Eksternal (Payment Link)</option>
              <option value="custom_api">Endpoint API Payment Gateway (Tripay/Midtrans/Xendit)</option>
            </select>
          </div>

          <div className="flex items-end pb-1">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={config.requireBuyerPhone}
                onChange={(e) =>
                  updateConfig({
                    ...config,
                    requireBuyerPhone: e.target.checked,
                  })
                }
              />
              <span>Wajibkan Nomor WhatsApp/HP Pembeli saat Checkout</span>
            </label>
          </div>
        </div>
      </div>

      {/* SECTION C1: VZ PAY (pay.vz.gay · TRIPAY PAYMENT GATEWAY) COMING SOON CARD */}
      <div
        data-testid="vz-pay-tripay-coming-soon-card"
        className="p-5 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20 space-y-4"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                1. VZ Pay Ecosystem Gateway —{' '}
                <span className="font-mono text-blue-600 dark:text-blue-400">pay.vz.gay</span>
              </h4>
              <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                <Clock className="w-3 h-3" /> Coming Soon · Powered by Tripay Payment Gateway
              </span>
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed max-w-3xl">
              {lang === 'id'
                ? 'Gateway pembayaran terpadu resmi ekosistem vz.gay di pay.vz.gay yang terhubung langsung dengan Tripay Payment Gateway. Saat aktif penuh, invoice QRIS Dinamis, Virtual Account semua bank nasional, dan E-Wallet diterbitkan otomatis lengkap dengan verifikasi callback real-time tanpa cek mutasi manual.'
                : 'Official vz.gay ecosystem payment gateway at pay.vz.gay powered by Tripay Payment Gateway. Automatically issues dynamic QRIS, Bank Virtual Accounts, and E-Wallet checkouts with real-time webhook settlement.'}
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={config.channels.vz_pay_tripay.waitlistJoined}
            onClick={() => toggleMatrixChannel('vz_pay_tripay')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              config.channels.vz_pay_tripay.waitlistJoined
                ? 'bg-blue-600 text-white'
                : 'bg-slate-900 dark:bg-[#232938] text-white hover:bg-blue-600'
            }`}
          >
            {config.channels.vz_pay_tripay.waitlistJoined && (
              <CheckCircle2 className="w-3.5 h-3.5" />
            )}
            <span>
              {config.channels.vz_pay_tripay.waitlistJoined
                ? 'Pre-Konfigurasi pay.vz.gay (Tripay) Tersimpan'
                : 'Daftar & Pre-Konfigurasi pay.vz.gay'}
            </span>
          </button>
        </div>

        {/* Preview of Automated Tripay Channels */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              {lang === 'id'
                ? 'Pratinjau Channel Pembayaran Otomatis Tripay (Pilih channel yang akan diaktifkan di toko Anda):'
                : 'Tripay Automated Payment Channels Preview (Pre-select channels for your store):'}
            </span>
            <span className="font-mono text-[11px] text-blue-700 dark:text-blue-300 tabular-nums">
              {config.channels.vz_pay_tripay.selectedTripayChannels.length} /{' '}
              {TRIPAY_AUTOMATED_CHANNEL_CATALOG.length} Channel Tripay Dipilih
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
            {TRIPAY_AUTOMATED_CHANNEL_CATALOG.map((ch) => {
              const selected = config.channels.vz_pay_tripay.selectedTripayChannels.includes(
                ch.code
              );
              return (
                <button
                  key={ch.code}
                  type="button"
                  onClick={() => toggleTripayChannel(ch.code)}
                  className={`text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                    selected
                      ? 'border-blue-500 bg-white dark:bg-[#13161C] text-slate-900 dark:text-white'
                      : 'border-slate-200/80 dark:border-[#232732] bg-white/50 dark:bg-[#0B0D11]/60 text-slate-500 opacity-75'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-[11px] font-bold text-blue-600 dark:text-blue-400">
                      {ch.code}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {ch.feePreview}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] font-semibold leading-tight truncate">
                    {ch.name}
                  </div>
                  <div className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                    {ch.settlement}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* SECTION C2 & C3: QRIS STATIS MERCHANT & TRANSFER BANK/E-WALLET MANUAL */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Channel 2: QRIS Statis Milik Merchant */}
        <div className="lg:col-span-5 p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <QrCode className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                2. QRIS Statis Milik Merchant
              </h4>
            </div>
            <button
              type="button"
              onClick={() => toggleMatrixChannel('qris_static')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                config.channels.qris_static.enabled
                  ? 'bg-emerald-600 text-white'
                  : 'border border-slate-300 dark:border-[#2A303E] text-slate-500'
              }`}
            >
              {config.channels.qris_static.enabled ? 'Aktif' : 'Nonaktif'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Nama Merchant di QRIS
              </label>
              <input
                type="text"
                value={config.channels.qris_static.merchantName}
                onChange={(e) =>
                  updateConfig({
                    ...config,
                    channels: {
                      ...config.channels,
                      qris_static: {
                        ...config.channels.qris_static,
                        merchantName: e.target.value,
                      },
                    },
                  })
                }
                placeholder={site.name}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                NMID QRIS (Opsional)
              </label>
              <input
                type="text"
                value={config.channels.qris_static.nmid}
                onChange={(e) =>
                  updateConfig({
                    ...config,
                    channels: {
                      ...config.channels,
                      qris_static: {
                        ...config.channels.qris_static,
                        nmid: e.target.value,
                      },
                    },
                  })
                }
                placeholder="ID1026000000000"
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                Gambar Kode QRIS Toko
              </span>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold hover:underline cursor-pointer">
                  <Upload className="w-3 h-3" />
                  <span>Unggah File QRIS</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleQrisFileUpload}
                    className="hidden"
                  />
                </label>
                {onOpenMediaTab && (
                  <button
                    type="button"
                    onClick={onOpenMediaTab}
                    className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    <ImageIcon className="w-3 h-3" />
                    <span>Pustaka Media</span>
                  </button>
                )}
              </div>
            </div>

            {media.filter((m) => m.assetKind !== 'audio' && m.assetKind !== 'pdf').length > 0 && (
              <select
                aria-label="Pilih gambar QRIS dari pustaka media"
                value={config.channels.qris_static.qrisImageUrl}
                onChange={(e) =>
                  updateConfig({
                    ...config,
                    channels: {
                      ...config.channels,
                      qris_static: {
                        ...config.channels.qris_static,
                        qrisImageUrl: e.target.value,
                      },
                    },
                  })
                }
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
              >
                <option value="">Gunakan Kartu QRIS Standar Toko (Otomatis)</option>
                {media
                  .filter((m) => m.assetKind !== 'audio' && m.assetKind !== 'pdf')
                  .map((m) => (
                    <option key={m.id} value={m.url}>
                      {m.filename} ({m.folderPath || '/'})
                    </option>
                  ))}
              </select>
            )}

            <input
              type="text"
              value={
                config.channels.qris_static.qrisImageUrl.startsWith('data:')
                  ? ''
                  : config.channels.qris_static.qrisImageUrl
              }
              onChange={(e) =>
                updateConfig({
                  ...config,
                  channels: {
                    ...config.channels,
                    qris_static: {
                      ...config.channels.qris_static,
                      qrisImageUrl: e.target.value,
                    },
                  },
                })
              }
              placeholder="Atau tempel URL gambar QRIS https://..."
              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white"
            />
          </div>

          {/* Live QRIS Card Preview */}
          <div className="p-3 rounded-xl border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11] flex flex-col items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrisPreviewSrc}
              alt={`QRIS ${config.channels.qris_static.merchantName}`}
              className="w-44 h-52 object-contain rounded-lg border border-slate-200 dark:border-[#232732] bg-white p-1.5"
            />
            {config.channels.qris_static.qrisImageUrl && (
              <button
                type="button"
                onClick={() =>
                  updateConfig({
                    ...config,
                    channels: {
                      ...config.channels,
                      qris_static: {
                        ...config.channels.qris_static,
                        qrisImageUrl: '',
                      },
                    },
                  })
                }
                className="text-[11px] text-red-600 dark:text-red-400 hover:underline cursor-pointer"
              >
                Reset ke QRIS Standar
              </button>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Instruksi Pembayaran QRIS
            </label>
            <textarea
              rows={2}
              value={config.channels.qris_static.instructions}
              onChange={(e) =>
                updateConfig({
                  ...config,
                  channels: {
                    ...config.channels,
                    qris_static: {
                      ...config.channels.qris_static,
                      instructions: e.target.value,
                    },
                  },
                })
              }
              className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
            />
          </div>
        </div>

        {/* Channel 3: Transfer Bank & E-Wallet Manual */}
        <div className="lg:col-span-7 p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                3. Transfer Bank & E-Wallet Manual ({config.channels.bank_transfer.accounts.length})
              </h4>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleAddBankAccount}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-900 dark:bg-[#232938] hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Tambah Rekening / E-Wallet</span>
              </button>
              <button
                type="button"
                onClick={() => toggleMatrixChannel('bank_transfer')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                  config.channels.bank_transfer.enabled
                    ? 'bg-emerald-600 text-white'
                    : 'border border-slate-300 dark:border-[#2A303E] text-slate-500'
                }`}
              >
                {config.channels.bank_transfer.enabled ? 'Aktif' : 'Nonaktif'}
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {config.channels.bank_transfer.accounts.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-[#2A303E] text-xs text-slate-500 text-center">
                Belum ada rekening bank atau nomor e-wallet. Klik &ldquo;Tambah Rekening / E-Wallet&rdquo; di atas.
              </div>
            ) : (
              config.channels.bank_transfer.accounts.map((acc) => (
                <div
                  key={acc.id}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11] space-y-2.5"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <div className="sm:col-span-3">
                      <select
                        value={acc.providerType}
                        onChange={(e) =>
                          handleUpdateBankAccount(acc.id, {
                            providerType: e.target.value as 'bank' | 'ewallet',
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-xs text-slate-900 dark:text-white"
                      >
                        <option value="bank">Rekening Bank</option>
                        <option value="ewallet">Nomor E-Wallet</option>
                      </select>
                    </div>
                    <div className="sm:col-span-4">
                      <input
                        type="text"
                        value={acc.bankName}
                        onChange={(e) =>
                          handleUpdateBankAccount(acc.id, { bankName: e.target.value })
                        }
                        placeholder="Nama Bank / E-Wallet (mis: BCA / DANA)"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <input
                        type="text"
                        value={acc.accountNumber}
                        onChange={(e) =>
                          handleUpdateBankAccount(acc.id, { accountNumber: e.target.value })
                        }
                        placeholder="Nomor Rekening / HP"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] font-mono text-xs text-slate-900 dark:text-white tabular-nums"
                      />
                    </div>
                    <div className="sm:col-span-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleRemoveBankAccount(acc.id)}
                        aria-label={`Hapus ${acc.bankName}`}
                        className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={acc.accountHolder}
                      onChange={(e) =>
                        handleUpdateBankAccount(acc.id, { accountHolder: e.target.value })
                      }
                      placeholder="Atas Nama Pemilik Rekening"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-xs text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      value={acc.note || ''}
                      onChange={(e) =>
                        handleUpdateBankAccount(acc.id, { note: e.target.value })
                      }
                      placeholder="Catatan tambahan (opsional)"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              ))
            )}
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Instruksi Transfer Manual
            </label>
            <textarea
              rows={2}
              value={config.channels.bank_transfer.instructions}
              onChange={(e) =>
                updateConfig({
                  ...config,
                  channels: {
                    ...config.channels,
                    bank_transfer: {
                      ...config.channels.bank_transfer,
                      instructions: e.target.value,
                    },
                  },
                })
              }
              className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
            />
          </div>
        </div>
      </div>

      {/* SECTION C4 & C6: WHATSAPP CHECKOUT & COD / STORE PICKUP */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Channel 4: Checkout via WhatsApp */}
        <div className="lg:col-span-6 p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MessageCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                4. Checkout via WhatsApp (Ringkasan Pesanan Otomatis)
              </h4>
            </div>
            <button
              type="button"
              onClick={() => toggleMatrixChannel('whatsapp_checkout')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                config.channels.whatsapp_checkout.enabled
                  ? 'bg-emerald-600 text-white'
                  : 'border border-slate-300 dark:border-[#2A303E] text-slate-500'
              }`}
            >
              {config.channels.whatsapp_checkout.enabled ? 'Aktif' : 'Nonaktif'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Nomor WhatsApp Admin (628...)
              </label>
              <input
                type="text"
                value={config.channels.whatsapp_checkout.whatsappNumber}
                onChange={(e) =>
                  updateConfig({
                    ...config,
                    channels: {
                      ...config.channels,
                      whatsapp_checkout: {
                        ...config.channels.whatsapp_checkout,
                        whatsappNumber: sanitizeWhatsappNumber(e.target.value),
                      },
                    },
                  })
                }
                placeholder="6281288990011"
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Nama Admin Penerima
              </label>
              <input
                type="text"
                value={config.channels.whatsapp_checkout.adminName}
                onChange={(e) =>
                  updateConfig({
                    ...config,
                    channels: {
                      ...config.channels,
                      whatsapp_checkout: {
                        ...config.channels.whatsapp_checkout,
                        adminName: e.target.value,
                      },
                    },
                  })
                }
                placeholder={`Admin ${site.name}`}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Kalimat Sapaan Pembuka Pesan WhatsApp
            </label>
            <input
              type="text"
              value={config.channels.whatsapp_checkout.greetingTemplate}
              onChange={(e) =>
                updateConfig({
                  ...config,
                  channels: {
                    ...config.channels,
                    whatsapp_checkout: {
                      ...config.channels.whatsapp_checkout,
                      greetingTemplate: e.target.value,
                    },
                  },
                })
              }
              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={config.channels.whatsapp_checkout.askShippingAddress}
              onChange={(e) =>
                updateConfig({
                  ...config,
                  channels: {
                    ...config.channels,
                    whatsapp_checkout: {
                      ...config.channels.whatsapp_checkout,
                      askShippingAddress: e.target.checked,
                    },
                  },
                })
              }
            />
            <span>Sertakan Kolom Alamat Pengiriman di Form Checkout</span>
          </label>

          <div className="p-3 rounded-lg border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11] space-y-1">
            <span className="block text-[10px] font-mono uppercase text-slate-500">
              Pratinjau Format Pesan WhatsApp Otomatis:
            </span>
            <pre className="text-[11px] font-mono text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed max-h-32 overflow-y-auto">
              {waPreview.messageText}
            </pre>
          </div>
        </div>

        {/* Channel 6: Bayar di Tempat (COD) / Ambil di Toko */}
        <div className="lg:col-span-6 p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                6. Bayar di Tempat (COD) atau Ambil di Toko
              </h4>
            </div>
            <button
              type="button"
              onClick={() => toggleMatrixChannel('cod_pickup')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                config.channels.cod_pickup.enabled
                  ? 'bg-emerald-600 text-white'
                  : 'border border-slate-300 dark:border-[#2A303E] text-slate-500'
              }`}
            >
              {config.channels.cod_pickup.enabled ? 'Aktif' : 'Nonaktif'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.channels.cod_pickup.allowCod}
                onChange={(e) =>
                  updateConfig({
                    ...config,
                    channels: {
                      ...config.channels,
                      cod_pickup: {
                        ...config.channels.cod_pickup,
                        allowCod: e.target.checked,
                      },
                    },
                  })
                }
              />
              <span>Izinkan Bayar di Tempat (COD Kurir)</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.channels.cod_pickup.allowStorePickup}
                onChange={(e) =>
                  updateConfig({
                    ...config,
                    channels: {
                      ...config.channels,
                      cod_pickup: {
                        ...config.channels.cod_pickup,
                        allowStorePickup: e.target.checked,
                      },
                    },
                  })
                }
              />
              <span>Izinkan Ambil di Toko (Self-Pickup)</span>
            </label>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Area Jangkauan COD / Jam Operasional
            </label>
            <input
              type="text"
              value={config.channels.cod_pickup.coverageArea}
              onChange={(e) =>
                updateConfig({
                  ...config,
                  channels: {
                    ...config.channels,
                    cod_pickup: {
                      ...config.channels.cod_pickup,
                      coverageArea: e.target.value,
                    },
                  },
                })
              }
              placeholder="Kurir Instan Dalam Kota (09.00 - 20.00 WIB)"
              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Alamat Toko Fisik (Untuk Ambil di Tempat)
            </label>
            <input
              type="text"
              value={config.channels.cod_pickup.storeAddress}
              onChange={(e) =>
                updateConfig({
                  ...config,
                  channels: {
                    ...config.channels,
                    cod_pickup: {
                      ...config.channels.cod_pickup,
                      storeAddress: e.target.value,
                    },
                  },
                })
              }
              placeholder={`Outlet Resmi ${site.name}`}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Instruksi COD / Pengambilan Pesanan
            </label>
            <textarea
              rows={2}
              value={config.channels.cod_pickup.instructions}
              onChange={(e) =>
                updateConfig({
                  ...config,
                  channels: {
                    ...config.channels,
                    cod_pickup: {
                      ...config.channels.cod_pickup,
                      instructions: e.target.value,
                    },
                  },
                })
              }
              className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
            />
          </div>
        </div>
      </div>

      {/* SECTION C5: EXTERNAL PAYMENT LINK + FRONTEND CLIENT API CONFIGURATOR */}
      <div
        data-testid="external-payment-api-panel"
        className="p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Code2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                5. Tautan Pembayaran Eksternal & Konfigurasi API Payment Gateway via Frontend
              </h4>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Hubungkan halaman Payment Link (Lynk.id, Saweria, Midtrans, Xendit, Mayar, Tripay) sekaligus konfigurasi parameter REST API Payment Gateway langsung melalui antarmuka frontend agar mudah diatur oleh client/merchant.
            </p>
          </div>
          <button
            type="button"
            onClick={() => toggleMatrixChannel('external_link')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              config.channels.external_link.enabled
                ? 'bg-emerald-600 text-white'
                : 'border border-slate-300 dark:border-[#2A303E] text-slate-500'
            }`}
          >
            {config.channels.external_link.enabled ? 'Kanal Eksternal & API Aktif' : 'Aktifkan Kanal Eksternal & API'}
          </button>
        </div>

        {/* Provider Presets */}
        <div>
          <span className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-2">
            Pilih Preset Provider Payment Link / Payment Gateway:
          </span>
          <div className="flex flex-wrap gap-2">
            {EXTERNAL_PROVIDER_PRESETS.map((preset) => {
              const active = config.channels.external_link.providerPreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectExternalPreset(preset.id)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-slate-700 dark:text-slate-300 hover:border-emerald-400'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Payment Link URL & Button Label */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-7">
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              URL Tautan Pembayaran Eksternal (Wajib https://)
            </label>
            <input
              type="url"
              value={config.channels.external_link.checkoutUrl}
              onChange={(e) =>
                updateConfig({
                  ...config,
                  channels: {
                    ...config.channels,
                    external_link: {
                      ...config.channels.external_link,
                      checkoutUrl: e.target.value,
                    },
                  },
                })
              }
              placeholder="https://app.midtrans.com/payment-links/..."
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div className="md:col-span-5">
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Label Tombol Pembayaran di Keranjang
            </label>
            <input
              type="text"
              value={config.channels.external_link.buttonLabel}
              onChange={(e) =>
                updateConfig({
                  ...config,
                  channels: {
                    ...config.channels,
                    external_link: {
                      ...config.channels.external_link,
                      buttonLabel: e.target.value,
                    },
                  },
                })
              }
              placeholder="Bayar via Payment Link"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
            />
          </div>
        </div>

        {/* Frontend API Configurator Box */}
        <div className="p-4 rounded-xl border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h5 className="font-display text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Code2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Konfigurasi Endpoint & Payload API Payment Gateway (Frontend Client Setup)</span>
              </h5>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Memudahkan client mengatur Endpoint REST API, Kode Merchant, Channel Code, serta Callback & Return URL langsung dari dashboard tanpa menyunting kode.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={config.channels.external_link.apiConfig.apiEnabled}
              onClick={() =>
                updateConfig({
                  ...config,
                  channels: {
                    ...config.channels,
                    external_link: {
                      ...config.channels.external_link,
                      enabled: true,
                      apiConfig: {
                        ...config.channels.external_link.apiConfig,
                        apiEnabled: !config.channels.external_link.apiConfig.apiEnabled,
                      },
                    },
                  },
                })
              }
              className={`px-3 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                config.channels.external_link.apiConfig.apiEnabled
                  ? 'bg-blue-600 text-white'
                  : 'border border-slate-300 dark:border-[#2A303E] text-slate-600 dark:text-slate-300'
              }`}
            >
              {config.channels.external_link.apiConfig.apiEnabled
                ? 'Mode Integrasi API: AKTIF'
                : 'Aktifkan Mode Integrasi API'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Provider Schema API
              </label>
              <select
                value={config.channels.external_link.apiConfig.provider}
                onChange={(e) =>
                  updateConfig({
                    ...config,
                    channels: {
                      ...config.channels,
                      external_link: {
                        ...config.channels.external_link,
                        apiConfig: {
                          ...config.channels.external_link.apiConfig,
                          provider: e.target.value as SitePaymentConfig['channels']['external_link']['apiConfig']['provider'],
                        },
                      },
                    },
                  })
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-xs text-slate-900 dark:text-white"
              >
                <option value="tripay">Tripay Transaction API</option>
                <option value="midtrans">Midtrans Snap API</option>
                <option value="xendit">Xendit Invoice v2 API</option>
                <option value="mayar">Mayar Headless Payment API</option>
                <option value="custom_rest">Custom Webhook / REST API</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Mode Environment
              </label>
              <select
                value={config.channels.external_link.apiConfig.environment}
                onChange={(e) => {
                  const nextEnv = e.target.value === 'production' ? 'production' : 'sandbox';
                  const preset = EXTERNAL_PROVIDER_PRESETS.find(
                    (p) => p.id === config.channels.external_link.providerPreset
                  );
                  updateConfig({
                    ...config,
                    channels: {
                      ...config.channels,
                      external_link: {
                        ...config.channels.external_link,
                        apiConfig: {
                          ...config.channels.external_link.apiConfig,
                          environment: nextEnv,
                          apiEndpointUrl: preset
                            ? nextEnv === 'production'
                              ? preset.defaultProdEndpoint
                              : preset.defaultSandboxEndpoint
                            : config.channels.external_link.apiConfig.apiEndpointUrl,
                        },
                      },
                    },
                  });
                }}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-xs text-slate-900 dark:text-white"
              >
                <option value="sandbox">Sandbox / Testing</option>
                <option value="production">Production / Live</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Kode Merchant / Store ID
              </label>
              <input
                type="text"
                value={config.channels.external_link.apiConfig.merchantCode}
                onChange={(e) =>
                  updateConfig({
                    ...config,
                    channels: {
                      ...config.channels,
                      external_link: {
                        ...config.channels.external_link,
                        apiConfig: {
                          ...config.channels.external_link.apiConfig,
                          merchantCode: e.target.value,
                        },
                      },
                    },
                  })
                }
                placeholder="T0001 / M-STORE"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] font-mono text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Kode Channel Default (method)
              </label>
              <input
                type="text"
                value={config.channels.external_link.apiConfig.paymentChannelCode}
                onChange={(e) =>
                  updateConfig({
                    ...config,
                    channels: {
                      ...config.channels,
                      external_link: {
                        ...config.channels.external_link,
                        apiConfig: {
                          ...config.channels.external_link.apiConfig,
                          paymentChannelCode: e.target.value,
                        },
                      },
                    },
                  })
                }
                placeholder="QRIS2 / BRIVA / BCAVA"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] font-mono text-xs text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-6">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Endpoint REST API Pembayaran (https://)
              </label>
              <input
                type="url"
                value={config.channels.external_link.apiConfig.apiEndpointUrl}
                onChange={(e) =>
                  updateConfig({
                    ...config,
                    channels: {
                      ...config.channels,
                      external_link: {
                        ...config.channels.external_link,
                        apiConfig: {
                          ...config.channels.external_link.apiConfig,
                          apiEndpointUrl: e.target.value,
                        },
                      },
                    },
                  })
                }
                placeholder="https://tripay.co.id/api-sandbox/transaction/create"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] font-mono text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Nama Header Auth
              </label>
              <input
                type="text"
                value={config.channels.external_link.apiConfig.authHeaderName}
                onChange={(e) =>
                  updateConfig({
                    ...config,
                    channels: {
                      ...config.channels,
                      external_link: {
                        ...config.channels.external_link,
                        apiConfig: {
                          ...config.channels.external_link.apiConfig,
                          authHeaderName: e.target.value,
                        },
                      },
                    },
                  })
                }
                placeholder="Authorization / X-API-Key"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] font-mono text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Public / Client Token Identifier
              </label>
              <input
                type="password"
                value={config.channels.external_link.apiConfig.publicClientKey}
                onChange={(e) =>
                  updateConfig({
                    ...config,
                    channels: {
                      ...config.channels,
                      external_link: {
                        ...config.channels.external_link,
                        apiConfig: {
                          ...config.channels.external_link.apiConfig,
                          publicClientKey: e.target.value,
                        },
                      },
                    },
                  })
                }
                placeholder="Client token / public key..."
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] font-mono text-xs text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Callback Webhook URL
              </label>
              <input
                type="url"
                value={config.channels.external_link.apiConfig.callbackWebhookUrl}
                onChange={(e) =>
                  updateConfig({
                    ...config,
                    channels: {
                      ...config.channels,
                      external_link: {
                        ...config.channels.external_link,
                        apiConfig: {
                          ...config.channels.external_link.apiConfig,
                          callbackWebhookUrl: e.target.value,
                        },
                      },
                    },
                  })
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] font-mono text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Return Redirect URL (Setelah Bayar)
              </label>
              <input
                type="url"
                value={config.channels.external_link.apiConfig.returnRedirectUrl}
                onChange={(e) =>
                  updateConfig({
                    ...config,
                    channels: {
                      ...config.channels,
                      external_link: {
                        ...config.channels.external_link,
                        apiConfig: {
                          ...config.channels.external_link.apiConfig,
                          returnRedirectUrl: e.target.value,
                        },
                      },
                    },
                  })
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] font-mono text-xs text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* Live Payload Preview & Simulator */}
          <div className="p-3.5 rounded-xl bg-[#0F1218] text-slate-100 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-mono text-[11px]">
                <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white font-bold">
                  POST
                </span>
                <span className="text-emerald-300 truncate max-w-md">
                  {apiPreview.endpointUrl}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(
                      JSON.stringify(apiPreview.bodyPayload, null, 2)
                    );
                    setCopiedPayload(true);
                    setTimeout(() => setCopiedPayload(false), 2000);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-mono text-slate-200 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  <span>{copiedPayload ? 'Tersalin!' : 'Salin JSON'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const validUrl = sanitizeExternalPaymentUrl(
                      config.channels.external_link.apiConfig.apiEndpointUrl
                    );
                    if (!validUrl) {
                      setActiveApiSimResult(
                        'Endpoint API harus menggunakan protokol https:// publik yang valid.'
                      );
                      return;
                    }
                    setActiveApiSimResult(
                      `Simulasi Request API (${apiPreview.provider.toUpperCase()} · ${apiPreview.environment.toUpperCase()}) siap dikirim ke ${validUrl} dengan merchant_ref ${config.invoicePrefix}-SAMPLE-01.`
                    );
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-700 text-[11px] font-semibold text-white cursor-pointer"
                >
                  <Send className="w-3 h-3" />
                  <span>Uji Konfigurasi Payload API</span>
                </button>
              </div>
            </div>

            <pre className="text-[11px] font-mono text-slate-300 overflow-x-auto max-h-44 leading-relaxed">
              {JSON.stringify(
                {
                  headers: apiPreview.headersPreview,
                  body: apiPreview.bodyPayload,
                },
                null,
                2
              )}
            </pre>

            {activeApiSimResult && (
              <div className="p-2.5 rounded-lg bg-emerald-950/60 border border-emerald-700/60 text-[11px] text-emerald-200 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{activeApiSimResult}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* SECTION D: OPT-IN MERCHANT UPGRADES (EMVCo QRIS Dinamis CRC-16, Down Payment DP, Multi-Gateway WA & Financial Summary) */}
      {(() => {
        const finSummary = computeMerchantFinancialSummary(site);
        const dynCfg = config.dynamicQris ?? {
          enabled: false,
          staticPayload: buildStandardStaticQrisPayload(
            config.channels.qris_static.merchantName || site.name,
            config.channels.qris_static.nmid || 'ID1026008899123'
          ),
          feeType: 'none' as const,
          feeValue: 0,
        };
        const dpCfg = config.downPayment ?? {
          enabled: false,
          mode: 'percentage' as const,
          percentage: 50,
          fixedAmountIdr: 50000,
          minOrderIdr: 50000,
          label: 'DP 50% (Uang Muka)',
        };
        const waGwCfg = config.whatsappGateway ?? {
          provider: 'direct_wa_me' as const,
          apiEndpointUrl: '',
          apiTokenPreview: '',
          senderNumber: config.channels.whatsapp_checkout.whatsappNumber,
          autoSendReminder: false,
          reminderTemplate:
            'Halo {name}, ini pengingat ramah untuk Invoice *{invoice}* di *{store}* ({host}). Tagihan saat ini: *Rp {amount}*. Terima kasih!',
        };
        const sampleAmount =
          sampleItems.reduce((a, b) => a + b.priceIdr * b.qty, 0) || 150000;
        const dpSim = calculateCheckoutDownPayment({
          totalIdr: sampleAmount,
          downPaymentConfig: dpCfg,
          selectedPayScheme: dpCfg.enabled ? 'dp' : 'full',
        });
        const qrisDynSim = buildDynamicQrisPayload({
          staticPayload: dynCfg.staticPayload,
          merchantName: config.channels.qris_static.merchantName || site.name,
          nmid: config.channels.qris_static.nmid,
          amountIdr: dpSim.payableNowIdr,
          feeType: dynCfg.feeType,
          feeValue: dynCfg.feeValue,
        });
        const staticCrcOk = verifyQrisCrc16(dynCfg.staticPayload);
        const reminderSim = buildWhatsappReminderMessage({
          siteName: site.name,
          siteHostname: site.hostname,
          invoiceNumber: `${config.invoicePrefix}-SAMPLE-01`,
          buyerName: 'Budi Santoso',
          buyerPhone: '6281234567890',
          payableNowIdr: dpSim.payableNowIdr,
          remainingBalanceIdr: dpSim.remainingBalanceIdr,
          gatewayConfig: waGwCfg,
        });

        return (
          <div
            data-testid="merchant-advanced-optin-section"
            className="p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-[#232732]">
              <div>
                <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  {lang === 'id'
                    ? 'Fitur Tambahan Merchant (Opt-In): QRIS Dinamis EMVCo CRC-16, Opsi DP, Multi-Gateway WA & Ringkasan Finansial'
                    : 'Optional Merchant Add-ons: Dynamic EMVCo QRIS CRC-16, Down Payment (DP), Multi-Gateway WA & Financial Summary'}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'id'
                    ? 'Aktifkan modul ini hanya jika toko Anda membutuhkan nominal QRIS otomatis per transaksi, pembayaran bertahap (DP), atau pengingat WhatsApp API.'
                    : 'Enable these optional modules only if your store needs transaction-amount QRIS payloads, down payments (DP), or WhatsApp API reminders.'}
                </p>
              </div>
              <span className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                MODUL OPSIONAL MERCHANT
              </span>
            </div>

            {/* 1. Financial Summary KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11]">
                <span className="block text-[10px] font-mono uppercase text-slate-500">
                  Produk Aktif
                </span>
                <span className="mt-1 block font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                  {finSummary.activeProductsCount} SKU
                </span>
              </div>
              <div className="p-3 rounded-xl border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11]">
                <span className="block text-[10px] font-mono uppercase text-slate-500">
                  Nilai Inventori Katalog
                </span>
                <span className="mt-1 block font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                  Rp {finSummary.activeCatalogValueIdr.toLocaleString('id-ID')}
                </span>
              </div>
              <div className="p-3 rounded-xl border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11]">
                <span className="block text-[10px] font-mono uppercase text-slate-500">
                  Proyeksi GMV Bulanan
                </span>
                <span className="mt-1 block font-mono text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  Rp {finSummary.estimatedMonthlyGmvIdr.toLocaleString('id-ID')}
                </span>
              </div>
              <div className="p-3 rounded-xl border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11]">
                <span className="block text-[10px] font-mono uppercase text-slate-500">
                  Estimasi Porsi DP / Lunas
                </span>
                <span className="mt-1 block font-mono text-xs font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                  DP Rp {finSummary.estimatedDpPortionIdr.toLocaleString('id-ID')}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* 2. EMVCo Dynamic QRIS Generator (CRC-16/CCITT-FALSE) */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      Generator EMVCo QRIS Dinamis (CRC-16)
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Sisipkan Tag 54 nominal otomatis &amp; hitung ulang checksum CRC-16/CCITT-FALSE.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={dynCfg.enabled}
                    data-testid="toggle-dynamic-qris-btn"
                    onClick={() =>
                      updateConfig({
                        ...config,
                        dynamicQris: {
                          ...dynCfg,
                          enabled: !dynCfg.enabled,
                        },
                      })
                    }
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                      dynCfg.enabled
                        ? 'bg-emerald-600 text-white'
                        : 'border border-slate-300 dark:border-[#2A303E] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {dynCfg.enabled ? 'Aktif' : 'Nonaktif'}
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Payload String QRIS Statis EMVCo (000201...)
                  </label>
                  <textarea
                    rows={2}
                    value={dynCfg.staticPayload}
                    onChange={(e) =>
                      updateConfig({
                        ...config,
                        dynamicQris: {
                          ...dynCfg,
                          staticPayload: e.target.value,
                        },
                      })
                    }
                    className="w-full p-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] font-mono text-[11px] text-slate-900 dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Skema Biaya Layanan
                    </label>
                    <select
                      value={dynCfg.feeType}
                      onChange={(e) =>
                        updateConfig({
                          ...config,
                          dynamicQris: {
                            ...dynCfg,
                            feeType: e.target.value as 'none' | 'fixed_idr' | 'percent',
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-xs text-slate-900 dark:text-white"
                    >
                      <option value="none">Tanpa Biaya (Rp 0)</option>
                      <option value="fixed_idr">Nominal Tetap (Rp)</option>
                      <option value="percent">Persentase (%)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Nilai Biaya Layanan
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={dynCfg.feeValue}
                      onChange={(e) =>
                        updateConfig({
                          ...config,
                          dynamicQris: {
                            ...dynCfg,
                            feeValue: Math.max(0, Number(e.target.value) || 0),
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] font-mono text-xs text-slate-900 dark:text-white tabular-nums"
                    />
                  </div>
                </div>

                <div className="p-2.5 rounded-lg bg-slate-900 text-slate-100 font-mono text-[10px] space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-emerald-400 font-bold">
                      CRC-16: 0x{qrisDynSim.crc16} ({staticCrcOk ? 'VALID' : 'AUTO-RECALC'})
                    </span>
                    <span className="tabular-nums">
                      Tag 54: Rp {qrisDynSim.amountInjected.toLocaleString('id-ID')}
                    </span>
                  </div>
                  <div className="truncate opacity-80">{qrisDynSim.payload}</div>
                </div>
              </div>

              {/* 3. Down Payment (DP) Option */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      Opsi Pembayaran DP (Uang Muka)
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Izinkan pembeli membayar DP (% atau nominal tetap) maupun Lunas 100%.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={dpCfg.enabled}
                    data-testid="toggle-down-payment-btn"
                    onClick={() =>
                      updateConfig({
                        ...config,
                        downPayment: {
                          ...dpCfg,
                          enabled: !dpCfg.enabled,
                        },
                      })
                    }
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                      dpCfg.enabled
                        ? 'bg-emerald-600 text-white'
                        : 'border border-slate-300 dark:border-[#2A303E] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {dpCfg.enabled ? 'Aktif' : 'Nonaktif'}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Skema Hitung DP
                    </label>
                    <select
                      value={dpCfg.mode}
                      onChange={(e) =>
                        updateConfig({
                          ...config,
                          downPayment: {
                            ...dpCfg,
                            mode: e.target.value as 'percentage' | 'fixed_idr',
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-xs text-slate-900 dark:text-white"
                    >
                      <option value="percentage">Persentase (%)</option>
                      <option value="fixed_idr">Nominal Tetap (Rp)</option>
                    </select>
                  </div>
                  {dpCfg.mode === 'percentage' ? (
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        Besaran DP (%)
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={95}
                        value={dpCfg.percentage}
                        onChange={(e) =>
                          updateConfig({
                            ...config,
                            downPayment: {
                              ...dpCfg,
                              percentage: Math.min(
                                95,
                                Math.max(5, Number(e.target.value) || 50)
                              ),
                            },
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] font-mono text-xs text-slate-900 dark:text-white tabular-nums"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        Nominal DP (Rp)
                      </label>
                      <input
                        type="number"
                        min={1000}
                        step={5000}
                        value={dpCfg.fixedAmountIdr}
                        onChange={(e) =>
                          updateConfig({
                            ...config,
                            downPayment: {
                              ...dpCfg,
                              fixedAmountIdr: Math.max(
                                1000,
                                Number(e.target.value) || 50000
                              ),
                            },
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] font-mono text-xs text-slate-900 dark:text-white tabular-nums"
                      />
                    </div>
                  )}
                </div>

                <div className="p-2.5 rounded-lg border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Simulasi Tagihan:</span>
                    <span className="font-mono font-bold tabular-nums">
                      Rp {sampleAmount.toLocaleString('id-ID')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
                    <span>Dibayar Saat Checkout ({dpSim.dpLabel}):</span>
                    <span className="font-mono tabular-nums">
                      Rp {dpSim.payableNowIdr.toLocaleString('id-ID')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-500 text-[11px]">
                    <span>Sisa Pelunasan:</span>
                    <span className="font-mono tabular-nums">
                      Rp {dpSim.remainingBalanceIdr.toLocaleString('id-ID')}
                    </span>
                  </div>
                </div>
              </div>

              {/* 4. Multi-Gateway WhatsApp & Invoice Reminder */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11] space-y-3">
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    Multi-Gateway WhatsApp &amp; Pengingat Invoice
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Pilih Direct wa.me atau gateway API (Fonnte, Wablas, Meta Cloud API).
                  </p>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Provider Gateway WhatsApp
                  </label>
                  <select
                    value={waGwCfg.provider}
                    onChange={(e) => {
                      const nextProv = e.target.value as WhatsappGatewayProvider;
                      const preset = WHATSAPP_GATEWAY_PRESETS.find((p) => p.id === nextProv);
                      updateConfig({
                        ...config,
                        whatsappGateway: {
                          ...waGwCfg,
                          provider: nextProv,
                          apiEndpointUrl: preset?.defaultEndpoint || waGwCfg.apiEndpointUrl,
                        },
                      });
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-xs text-slate-900 dark:text-white"
                  >
                    {WHATSAPP_GATEWAY_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>

                {waGwCfg.provider !== 'direct_wa_me' && (
                  <div className="grid grid-cols-1 gap-2">
                    <input
                      type="url"
                      value={waGwCfg.apiEndpointUrl}
                      onChange={(e) =>
                        updateConfig({
                          ...config,
                          whatsappGateway: {
                            ...waGwCfg,
                            apiEndpointUrl: e.target.value,
                          },
                        })
                      }
                      placeholder="https://api.fonnte.com/send"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] font-mono text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Pratinjau Pesan Pengingat Invoice:
                  </label>
                  <div className="p-2 rounded-lg border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed">
                    {reminderSim.messageText}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
