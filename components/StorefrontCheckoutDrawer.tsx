'use client';

import { useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Code2,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  MessageCircle,
  Minus,
  Plus,
  Printer,
  QrCode,
  Receipt,
  ShieldCheck,
  Sparkles,
  Trash2,
  Truck,
  Upload,
  X,
} from 'lucide-react';
import {
  buildDefaultQrisSvgDataUri,
  buildExternalApiCheckoutPayload,
  buildWhatsappCheckoutUrl,
  generateStoreInvoiceNumber,
  getEnabledPaymentChannels,
  normalizeSitePaymentConfig,
  sanitizeExternalPaymentUrl,
} from '@/lib/paymentEngine';
import {
  buildDynamicQrisPayload,
  calculateCheckoutDownPayment,
} from '@/lib/siteAddonsEngine';
import type {
  Language,
  MarketplaceProduct,
  MerchantPaymentChannelId,
  SiteProject,
} from '@/lib/types';

export interface StorefrontCartItem {
  product: MarketplaceProduct;
  qty: number;
}

interface StorefrontCheckoutDrawerProps {
  site: SiteProject;
  lang?: Language;
  isDark: boolean;
  accent: string;
  accentTextColor: string;
  radiusClass: string;
  cart: StorefrontCartItem[];
  onClose: () => void;
  onUpdateQty: (productId: string, delta: number) => void;
  onRemoveItem: (productId: string) => void;
  onClearCart: () => void;
}

export function StorefrontCheckoutDrawer({
  site,
  lang = 'id',
  isDark,
  accent,
  accentTextColor,
  radiusClass,
  cart,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
}: StorefrontCheckoutDrawerProps) {
  const paymentConfig = useMemo(
    () => normalizeSitePaymentConfig(site.paymentConfig, site),
    [site]
  );

  const enabledChannels = useMemo(
    () => getEnabledPaymentChannels(paymentConfig),
    [paymentConfig]
  );

  const [selectedChannelId, setSelectedChannelId] = useState<
    Exclude<MerchantPaymentChannelId, 'vz_pay_tripay'>
  >(() => {
    const def = paymentConfig.defaultChannel;
    if (
      def !== 'vz_pay_tripay' &&
      enabledChannels.some((c) => c.id === def)
    ) {
      return def;
    }
    return enabledChannels[0]?.id || 'qris_static';
  });

  const activeChannelId = enabledChannels.some((c) => c.id === selectedChannelId)
    ? selectedChannelId
    : enabledChannels[0]?.id || 'qris_static';

  const [buyerName, setBuyerName] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [buyerAddress, setBuyerAddress] = useState('');
  const [buyerNote, setBuyerNote] = useState('');
  const [codFulfillmentMode, setCodFulfillmentMode] = useState<'cod' | 'pickup'>(
    paymentConfig.channels.cod_pickup.allowCod ? 'cod' : 'pickup'
  );

  // Invoice & Proof of Payment states
  const [activeInvoiceNumber, setActiveInvoiceNumber] = useState<string>(() =>
    generateStoreInvoiceNumber(paymentConfig.invoicePrefix, site.hostname)
  );
  const [invoiceViewOpen, setInvoiceViewOpen] = useState(false);
  const [invoiceSnapshotItems, setInvoiceSnapshotItems] = useState<StorefrontCartItem[]>([]);
  const [proofReferenceText, setProofReferenceText] = useState('');
  const [proofImagePreview, setProofImagePreview] = useState<string>('');
  const [proofImageFilename, setProofImageFilename] = useState<string>('');
  const [proofSubmitted, setProofSubmitted] = useState(false);
  const [copiedAccountId, setCopiedAccountId] = useState<string | null>(null);

  // Completed order state for Mode 1 / Mode 2
  const [completedOrderReceipt, setCompletedOrderReceipt] = useState<{
    invoiceNumber: string;
    methodLabel: string;
    totalIdr: number;
    whatsappUrl: string;
    externalUrl?: string;
    apiPayloadJson?: string;
    messagePreview: string;
  } | null>(null);

  const [payWithDownPayment, setPayWithDownPayment] = useState<boolean>(false);

  const cartTotal = useMemo(
    () => cart.reduce((acc, item) => acc + item.product.priceIdr * item.qty, 0),
    [cart]
  );

  const activeItemsForInvoice =
    invoiceSnapshotItems.length > 0 ? invoiceSnapshotItems : cart;

  const activeTotalForInvoice = useMemo(
    () =>
      activeItemsForInvoice.reduce(
        (acc, item) => acc + item.product.priceIdr * item.qty,
        0
      ),
    [activeItemsForInvoice]
  );

  const dpBreakdown = useMemo(
    () =>
      calculateCheckoutDownPayment({
        totalIdr: cartTotal,
        downPaymentConfig: paymentConfig.downPayment,
        selectedPayScheme: payWithDownPayment ? 'dp' : 'full',
      }),
    [cartTotal, paymentConfig.downPayment, payWithDownPayment]
  );

  const invoiceDpBreakdown = useMemo(
    () =>
      calculateCheckoutDownPayment({
        totalIdr: activeTotalForInvoice,
        downPaymentConfig: paymentConfig.downPayment,
        selectedPayScheme: payWithDownPayment ? 'dp' : 'full',
      }),
    [activeTotalForInvoice, paymentConfig.downPayment, payWithDownPayment]
  );

  const liveDynamicQris = useMemo(() => {
    if (!paymentConfig.dynamicQris?.enabled) return null;
    const targetAmount = invoiceViewOpen
      ? invoiceDpBreakdown.payableNowIdr
      : dpBreakdown.payableNowIdr;
    return buildDynamicQrisPayload({
      staticPayload: paymentConfig.dynamicQris.staticPayload,
      merchantName:
        paymentConfig.channels.qris_static.merchantName || site.name,
      nmid: paymentConfig.channels.qris_static.nmid,
      amountIdr: targetAmount,
      feeType: paymentConfig.dynamicQris.feeType,
      feeValue: paymentConfig.dynamicQris.feeValue,
    });
  }, [
    paymentConfig.dynamicQris,
    paymentConfig.channels.qris_static.merchantName,
    paymentConfig.channels.qris_static.nmid,
    site.name,
    invoiceViewOpen,
    invoiceDpBreakdown.payableNowIdr,
    dpBreakdown.payableNowIdr,
  ]);

  const selectedChannelMeta =
    enabledChannels.find((c) => c.id === activeChannelId) || enabledChannels[0];

  const qrisImageSrc =
    paymentConfig.channels.qris_static.qrisImageUrl ||
    buildDefaultQrisSvgDataUri(
      paymentConfig.channels.qris_static.merchantName || site.name,
      paymentConfig.channels.qris_static.nmid || 'ID1026008899123'
    );

  const handleCopyAccount = (accId: string, accountNumber: string) => {
    navigator.clipboard?.writeText(accountNumber);
    setCopiedAccountId(accId);
    setTimeout(() => setCopiedAccountId(null), 1800);
  };

  const handleProofFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return;
    setProofImageFilename(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setProofImagePreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePrimaryCheckoutAction = () => {
    if (cart.length === 0) return;

    const nextInv = generateStoreInvoiceNumber(
      paymentConfig.invoicePrefix,
      site.hostname
    );
    setActiveInvoiceNumber(nextInv);

    const formattedItems = cart.map((c) => ({
      name: c.product.name,
      sku: c.product.sku,
      qty: c.qty,
      priceIdr: c.product.priceIdr,
    }));

    const methodLabel =
      activeChannelId === 'cod_pickup'
        ? codFulfillmentMode === 'pickup'
          ? 'Ambil Langsung di Toko (Self-Pickup)'
          : 'Bayar di Tempat (COD)'
        : selectedChannelMeta?.labelId || 'QRIS Statis Toko';

    const waBuilt = buildWhatsappCheckoutUrl({
      config: paymentConfig,
      siteName: site.name,
      siteHostname: site.hostname,
      items: formattedItems,
      buyerName: buyerName || 'Pelanggan Toko',
      buyerPhone,
      buyerAddress:
        activeChannelId === 'cod_pickup' && codFulfillmentMode === 'pickup'
          ? `Ambil di Toko: ${paymentConfig.channels.cod_pickup.storeAddress}`
          : buyerAddress,
      buyerNote,
      selectedMethodLabel: methodLabel,
      invoiceNumber: nextInv,
    });

    const extUrl = sanitizeExternalPaymentUrl(
      paymentConfig.channels.external_link.checkoutUrl
    );

    const apiBuilt = paymentConfig.channels.external_link.apiConfig.apiEnabled
      ? buildExternalApiCheckoutPayload({
          config: paymentConfig,
          siteHostname: site.hostname,
          siteName: site.name,
          invoiceNumber: nextInv,
          items: formattedItems.map((it) => ({
            sku: it.sku || 'ITEM',
            name: it.name,
            priceIdr: it.priceIdr,
            qty: it.qty,
          })),
          buyerName: buyerName || 'Pelanggan Toko',
          buyerPhone: buyerPhone || '6281200000000',
        })
      : null;

    // Mode 3: Store Invoice Page with Proof of Payment Upload
    if (paymentConfig.checkoutFlowMode === 'store_invoice_proof') {
      setInvoiceSnapshotItems([...cart]);
      setProofSubmitted(false);
      setInvoiceViewOpen(true);
      onClearCart();
      return;
    }

    // Mode 2: Direct Redirect to WhatsApp or External Payment Link / API
    if (paymentConfig.checkoutFlowMode === 'direct_redirect') {
      const target = paymentConfig.directRedirectTarget;
      setCompletedOrderReceipt({
        invoiceNumber: nextInv,
        methodLabel:
          target === 'external_link'
            ? paymentConfig.channels.external_link.buttonLabel || 'Payment Link Eksternal'
            : target === 'custom_api'
              ? `API Gateway (${paymentConfig.channels.external_link.apiConfig.provider.toUpperCase()})`
              : 'Checkout Langsung via WhatsApp',
        totalIdr: cartTotal,
        whatsappUrl: waBuilt.url,
        externalUrl: extUrl || undefined,
        apiPayloadJson: apiBuilt
          ? JSON.stringify(apiBuilt.bodyPayload, null, 2)
          : undefined,
        messagePreview: waBuilt.messageText,
      });
      onClearCart();
      return;
    }

    // Mode 1 (Default): Modal Assisted -> Select payment method, view QRIS/instructions, confirm via WhatsApp
    setCompletedOrderReceipt({
      invoiceNumber: nextInv,
      methodLabel,
      totalIdr: cartTotal,
      whatsappUrl: waBuilt.url,
      externalUrl:
        activeChannelId === 'external_link' && extUrl ? extUrl : undefined,
      apiPayloadJson:
        activeChannelId === 'external_link' && apiBuilt
          ? JSON.stringify(apiBuilt.bodyPayload, null, 2)
          : undefined,
      messagePreview: waBuilt.messageText,
    });
    onClearCart();
  };

  const invoiceWhatsappConfirmation = useMemo(() => {
    const formattedItems = activeItemsForInvoice.map((c) => ({
      name: c.product.name,
      sku: c.product.sku,
      qty: c.qty,
      priceIdr: c.product.priceIdr,
    }));
    const proofSummary = [
      proofReferenceText.trim() ? `Ref: ${proofReferenceText.trim()}` : '',
      proofImageFilename ? `Lampiran: ${proofImageFilename}` : '',
    ]
      .filter(Boolean)
      .join(' · ');

    return buildWhatsappCheckoutUrl({
      config: paymentConfig,
      siteName: site.name,
      siteHostname: site.hostname,
      items: formattedItems,
      buyerName: buyerName || 'Pelanggan Toko',
      buyerPhone,
      buyerAddress,
      buyerNote,
      selectedMethodLabel: selectedChannelMeta?.labelId || 'QRIS Statis Toko',
      invoiceNumber: activeInvoiceNumber,
      proofRef: proofSummary || 'Bukti pembayaran telah diunggah di Halaman Invoice Toko',
    });
  }, [
    activeItemsForInvoice,
    proofReferenceText,
    proofImageFilename,
    paymentConfig,
    site.name,
    site.hostname,
    buyerName,
    buyerPhone,
    buyerAddress,
    buyerNote,
    selectedChannelMeta,
    activeInvoiceNumber,
  ]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Keranjang Belanja & Checkout"
    >
      <div
        className={`w-full max-w-lg h-full flex flex-col p-5 sm:p-6 border-l overflow-hidden ${
          isDark
            ? 'bg-[#13161C] border-[#232732] text-slate-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3.5 border-b border-current/10 shrink-0">
          <div>
            <h3 className="font-display text-lg font-bold">
              {invoiceViewOpen
                ? `Invoice Toko · ${activeInvoiceNumber}`
                : lang === 'id'
                  ? 'Keranjang & Checkout Pesanan'
                  : 'Order Cart & Checkout'}
            </h3>
            <p className="text-[11px] font-mono opacity-70">
              {site.name} · {site.hostname}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup keranjang"
            className="p-1.5 rounded-lg hover:bg-current/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto py-4 space-y-4 pr-1">
          {/* STATE A: INTERACTIVE STORE INVOICE VIEW (MODE 3) */}
          {invoiceViewOpen ? (
            <div
              data-testid="storefront-invoice-proof-view"
              className="space-y-4"
            >
              <div className="p-4 rounded-xl border border-current/15 bg-current/[0.03] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-mono text-xs font-bold">
                    <Receipt className="w-4 h-4 text-emerald-500" />
                    <span className="tabular-nums">{activeInvoiceNumber}</span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                      proofSubmitted
                        ? 'bg-emerald-500/20 text-emerald-500 border border-emerald-500/30'
                        : 'bg-amber-500/20 text-amber-500 border border-amber-500/30'
                    }`}
                  >
                    {proofSubmitted
                      ? 'BUKTI BAYAR TERLAMPIR'
                      : 'MENUNGGU PEMBAYARAN'}
                  </span>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-current/10 text-xs">
                  {activeItemsForInvoice.map((item) => (
                    <div
                      key={item.product.id}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="truncate">
                        {item.qty}× {item.product.name}
                      </span>
                      <span className="font-mono tabular-nums font-semibold shrink-0">
                        Rp {(item.product.priceIdr * item.qty).toLocaleString('id-ID')}
                      </span>
                    </div>
                  ))}
                  <div className="flex items-center justify-between pt-2 border-t border-current/10 text-sm font-bold">
                    <span>Total Tagihan Invoice</span>
                    <span className="font-mono tabular-nums text-emerald-500">
                      Rp {activeTotalForInvoice.toLocaleString('id-ID')}
                    </span>
                  </div>
                  {invoiceDpBreakdown.isDpApplied && (
                    <div className="pt-1.5 space-y-1 text-xs border-t border-current/10">
                      <div className="flex items-center justify-between font-bold text-blue-500">
                        <span>Dibayar Sekarang ({invoiceDpBreakdown.dpLabel})</span>
                        <span className="font-mono tabular-nums">
                          Rp {invoiceDpBreakdown.payableNowIdr.toLocaleString('id-ID')}
                        </span>
                      </div>
                      <div className="flex items-center justify-between opacity-75">
                        <span>Sisa Pelunasan</span>
                        <span className="font-mono tabular-nums">
                          Rp {invoiceDpBreakdown.remainingBalanceIdr.toLocaleString('id-ID')}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-current/10 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof window !== 'undefined' && typeof window.print === 'function') {
                        window.print();
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-current/20 text-xs font-semibold hover:bg-current/10 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Cetak / Simpan Invoice PDF</span>
                  </button>
                  <span className="font-mono text-[10px] opacity-70">
                    {site.hostname}
                  </span>
                </div>
              </div>

              {/* Payment Method Switcher inside Invoice */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold">
                  Pilih Metode Pembayaran Invoice:
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {enabledChannels.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setSelectedChannelId(ch.id)}
                      className={`text-left p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                        activeChannelId === ch.id
                          ? 'border-emerald-500 bg-emerald-500/10 font-semibold'
                          : 'border-current/15 hover:border-current/30'
                      }`}
                    >
                      <div className="font-mono text-[10px] text-emerald-500 font-bold">
                        {ch.shortBadge}
                      </div>
                      <div className="truncate mt-0.5">{ch.labelId}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Selected Method Instructions in Invoice */}
              {activeChannelId === 'qris_static' && (
                <div className="p-3.5 rounded-xl border border-current/15 bg-current/[0.02] flex flex-col items-center text-center gap-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={qrisImageSrc}
                    alt={`QRIS ${paymentConfig.channels.qris_static.merchantName}`}
                    className="w-44 h-52 object-contain rounded-lg bg-white p-1.5 border border-slate-200"
                  />
                  <div className="text-xs font-bold">
                    {paymentConfig.channels.qris_static.merchantName}
                  </div>
                  {paymentConfig.channels.qris_static.nmid && (
                    <div className="font-mono text-[11px] opacity-70 tabular-nums">
                      NMID: {paymentConfig.channels.qris_static.nmid}
                    </div>
                  )}
                  <p className="text-[11px] opacity-80 leading-relaxed">
                    {paymentConfig.channels.qris_static.instructions}
                  </p>
                </div>
              )}

              {activeChannelId === 'bank_transfer' && (
                <div className="space-y-2">
                  {paymentConfig.channels.bank_transfer.accounts.map((acc) => (
                    <div
                      key={acc.id}
                      className="p-3 rounded-xl border border-current/15 bg-current/[0.02] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold">{acc.bankName}</div>
                        <div className="font-mono text-sm font-bold text-emerald-500 tabular-nums">
                          {acc.accountNumber}
                        </div>
                        <div className="text-[11px] opacity-75">
                          a.n. {acc.accountHolder}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyAccount(acc.id, acc.accountNumber)}
                        className="px-2.5 py-1.5 rounded-lg border border-current/20 text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>{copiedAccountId === acc.id ? 'Tersalin' : 'Salin'}</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Proof of Payment Upload & Verification Form */}
              <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold">
                  <Upload className="w-4 h-4 text-emerald-500" />
                  <span>Unggah Bukti Pembayaran / Referensi Transfer</span>
                </div>

                <div>
                  <label className="block text-[11px] opacity-80 mb-1">
                    Nomor Referensi / Nama Pengirim Rekening
                  </label>
                  <input
                    type="text"
                    value={proofReferenceText}
                    onChange={(e) => setProofReferenceText(e.target.value)}
                    placeholder="Contoh: Transfer BCA a.n. Budi - Ref 882910"
                    className="w-full px-3 py-2 rounded-lg border border-current/20 bg-transparent text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] opacity-80 mb-1">
                    Lampirkan Foto / Screenshot Struk Bukti Bayar (Opsional)
                  </label>
                  <label className="flex items-center justify-center gap-2 p-3 rounded-lg border border-dashed border-current/30 hover:border-emerald-500 text-xs font-semibold cursor-pointer">
                    <Upload className="w-4 h-4 text-emerald-500" />
                    <span>
                      {proofImageFilename
                        ? `Terlampir: ${proofImageFilename}`
                        : 'Pilih Gambar Struk / Screenshot Transfer'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleProofFileChange}
                      className="hidden"
                    />
                  </label>
                </div>

                {proofImagePreview && (
                  <div className="flex flex-col items-center gap-1.5 pt-1">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={proofImagePreview}
                      alt="Pratinjau Bukti Pembayaran"
                      className="max-h-40 rounded-lg border border-current/20 object-contain"
                    />
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setProofSubmitted(true)}
                  className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                >
                  {proofSubmitted
                    ? 'Bukti Pembayaran Tersimpan di Invoice'
                    : 'Simpan & Lampirkan Bukti Pembayaran'}
                </button>

                {proofSubmitted && (
                  <div className="p-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 space-y-2 text-xs">
                    <div className="flex items-center gap-1.5 font-bold text-emerald-500">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Invoice {activeInvoiceNumber} Siap Diverifikasi Merchant</span>
                    </div>
                    <p className="text-[11px] opacity-85 leading-relaxed">
                      Bukti pembayaran Anda telah tercatat pada invoice toko. Anda juga dapat meneruskan salinan invoice ini langsung ke WhatsApp Admin toko.
                    </p>
                    <a
                      href={invoiceWhatsappConfirmation.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Teruskan Invoice & Bukti Bayar ke WhatsApp</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setInvoiceViewOpen(false);
                  setCompletedOrderReceipt(null);
                }}
                className="w-full py-2 px-3 rounded-lg border border-current/20 text-xs font-semibold hover:bg-current/5 cursor-pointer"
              >
                Kembali ke Keranjang Toko
              </button>
            </div>
          ) : completedOrderReceipt ? (
            /* STATE B: COMPLETED ORDER RECEIPT FOR MODE 1 & MODE 2 */
            <div
              data-testid="storefront-order-receipt-card"
              className="p-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-500">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Pesanan Tercatat · {completedOrderReceipt.invoiceNumber}</span>
                </div>
                <span className="font-mono text-xs font-bold tabular-nums">
                  Rp {completedOrderReceipt.totalIdr.toLocaleString('id-ID')}
                </span>
              </div>

              <p className="text-xs opacity-90 leading-relaxed">
                Metode pembayaran dipilih:{' '}
                <strong>{completedOrderReceipt.methodLabel}</strong>. Silakan lanjutkan konfirmasi pesanan melalui kanal resmi merchant di bawah ini:
              </p>

              <div className="space-y-2">
                <a
                  href={completedOrderReceipt.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Kirim Rincian Pesanan ke WhatsApp Merchant</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>

                {completedOrderReceipt.externalUrl && (
                  <a
                    href={completedOrderReceipt.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>
                      {paymentConfig.channels.external_link.buttonLabel ||
                        'Buka Halaman Pembayaran Eksternal'}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>

              {completedOrderReceipt.apiPayloadJson && (
                <div className="p-2.5 rounded-lg bg-black/40 text-slate-200 space-y-1">
                  <span className="block font-mono text-[10px] uppercase text-emerald-300">
                    Payload API Payment Gateway ({paymentConfig.channels.external_link.apiConfig.provider.toUpperCase()}):
                  </span>
                  <pre className="font-mono text-[10px] overflow-x-auto max-h-28">
                    {completedOrderReceipt.apiPayloadJson}
                  </pre>
                </div>
              )}

              <button
                type="button"
                onClick={() => setCompletedOrderReceipt(null)}
                className="w-full py-1.5 px-3 rounded-lg border border-current/20 text-xs font-semibold hover:bg-current/10 cursor-pointer"
              >
                Buat Pesanan Baru
              </button>
            </div>
          ) : (
            /* STATE C: ACTIVE CART ITEMS + CONFIGURED CHECKOUT FLOW */
            <>
              {/* Cart Items */}
              {cart.length === 0 ? (
                <div className="p-6 rounded-xl border border-dashed border-current/15 text-center space-y-1">
                  <p className="text-sm font-semibold">Keranjang masih kosong</p>
                  <p className="text-xs opacity-70">
                    Pilih produk dari katalog etalase untuk melihat opsi pembayaran merchant.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {cart.map((item) => (
                    <div
                      key={item.product.id}
                      className="flex items-start justify-between gap-3 p-3 rounded-xl border border-current/10 bg-current/[0.02]"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold truncate">
                          {item.product.name}
                        </p>
                        <p className="text-xs font-mono opacity-75 tabular-nums mt-0.5">
                          {item.qty} × Rp{' '}
                          {item.product.priceIdr.toLocaleString('id-ID')} ={' '}
                          <strong>
                            Rp{' '}
                            {(item.product.priceIdr * item.qty).toLocaleString(
                              'id-ID'
                            )}
                          </strong>
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.product.id, -1)}
                          aria-label={`Kurangi ${item.product.name}`}
                          className="p-1 rounded-md border border-current/15 hover:bg-current/10 cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-1.5 font-mono text-xs font-bold tabular-nums">
                          {item.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.product.id, 1)}
                          aria-label={`Tambah ${item.product.name}`}
                          className="p-1 rounded-md border border-current/15 hover:bg-current/10 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.product.id)}
                          aria-label={`Hapus ${item.product.name}`}
                          className="p-1 text-red-500 hover:bg-red-500/10 rounded-md cursor-pointer ml-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Payment Method Selector & Details (Shown when cart has items or for preview) */}
              <div className="space-y-3 pt-2 border-t border-current/10">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold">
                    Metode Pembayaran Toko ({enabledChannels.length} Kanal Aktif)
                  </span>
                  <span className="font-mono text-[10px] opacity-70 uppercase">
                    {paymentConfig.checkoutFlowMode === 'direct_redirect'
                      ? 'Checkout Instan'
                      : paymentConfig.checkoutFlowMode === 'store_invoice_proof'
                        ? 'Invoice + Bukti Bayar'
                        : 'Pilih & Konfirmasi'}
                  </span>
                </div>

                {/* Enabled Payment Channels Pills/Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {enabledChannels.map((ch) => {
                    const isSelected = activeChannelId === ch.id;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        data-testid={`cart-payment-channel-${ch.id}`}
                        onClick={() => setSelectedChannelId(ch.id)}
                        className={`text-left p-2.5 rounded-xl border transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-emerald-500 bg-emerald-500/10'
                            : 'border-current/15 hover:border-current/30'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono text-[10px] font-bold text-emerald-500">
                            {ch.shortBadge}
                          </span>
                          {isSelected && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          )}
                        </div>
                        <div className="text-xs font-bold mt-0.5 truncate">
                          {ch.labelId}
                        </div>
                        <div className="text-[11px] opacity-70 truncate">
                          {ch.descriptionId}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* VZ Pay (pay.vz.gay · Tripay) Coming Soon Badge */}
                {paymentConfig.channels.vz_pay_tripay.waitlistJoined && (
                  <div className="p-2.5 rounded-xl border border-blue-500/30 bg-blue-500/10 flex items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Sparkles className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                      <span className="truncate">
                        <strong>VZ Pay (pay.vz.gay · Tripay)</strong> — Coming Soon (
                        {paymentConfig.channels.vz_pay_tripay.selectedTripayChannels.length}{' '}
                        channel otomatis)
                      </span>
                    </div>
                    <span className="font-mono text-[10px] font-bold text-blue-400 shrink-0">
                      SOON
                    </span>
                  </div>
                )}

                {/* Active Channel Instructions / QRIS / Bank Details */}
                {activeChannelId === 'qris_static' && (
                  <div
                    data-testid="cart-qris-static-box"
                    className="p-3.5 rounded-xl border border-current/15 bg-current/[0.02] flex flex-col items-center text-center gap-2"
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <QrCode className="w-4 h-4 text-emerald-500" />
                      <span>
                        QRIS Resmi {paymentConfig.channels.qris_static.merchantName}
                      </span>
                    </div>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={qrisImageSrc}
                      alt={`QRIS ${paymentConfig.channels.qris_static.merchantName}`}
                      className="w-40 h-48 object-contain rounded-lg bg-white p-1.5 border border-slate-200"
                    />
                    {paymentConfig.channels.qris_static.nmid && (
                      <span className="font-mono text-[11px] opacity-75 tabular-nums">
                        NMID: {paymentConfig.channels.qris_static.nmid}
                      </span>
                    )}
                    {liveDynamicQris && (
                      <div
                        data-testid="cart-dynamic-qris-crc16-box"
                        className="w-full p-2.5 rounded-lg bg-slate-900 text-slate-100 font-mono text-[10px] text-left space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-emerald-400 font-bold">
                            EMVCo QRIS Dinamis · CRC-16: 0x{liveDynamicQris.crc16}
                          </span>
                          <span className="tabular-nums">
                            Tag 54: Rp {liveDynamicQris.amountInjected.toLocaleString('id-ID')}
                          </span>
                        </div>
                        <div className="truncate opacity-80">{liveDynamicQris.payload}</div>
                      </div>
                    )}
                    <p className="text-[11px] opacity-80 leading-relaxed">
                      {paymentConfig.channels.qris_static.instructions}
                    </p>
                  </div>
                )}

                {activeChannelId === 'bank_transfer' && (
                  <div
                    data-testid="cart-bank-transfer-box"
                    className="space-y-2"
                  >
                    {paymentConfig.channels.bank_transfer.accounts.map((acc) => (
                      <div
                        key={acc.id}
                        className="p-3 rounded-xl border border-current/15 bg-current/[0.02] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs font-bold">
                            <Building2 className="w-3.5 h-3.5 text-emerald-500" />
                            <span>{acc.bankName}</span>
                          </div>
                          <div className="font-mono text-sm font-bold text-emerald-500 tabular-nums mt-0.5">
                            {acc.accountNumber}
                          </div>
                          <div className="text-[11px] opacity-75">
                            a.n. {acc.accountHolder}
                            {acc.note ? ` · ${acc.note}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyAccount(acc.id, acc.accountNumber)
                          }
                          className="px-2.5 py-1.5 rounded-lg border border-current/20 text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer hover:bg-current/10"
                        >
                          <Copy className="w-3 h-3" />
                          <span>
                            {copiedAccountId === acc.id ? 'Tersalin' : 'Salin'}
                          </span>
                        </button>
                      </div>
                    ))}
                    <p className="text-[11px] opacity-75">
                      {paymentConfig.channels.bank_transfer.instructions}
                    </p>
                  </div>
                )}

                {activeChannelId === 'cod_pickup' && (
                  <div
                    data-testid="cart-cod-pickup-box"
                    className="p-3.5 rounded-xl border border-current/15 bg-current/[0.02] space-y-2 text-xs"
                  >
                    <div className="flex items-center gap-1.5 font-bold">
                      <Truck className="w-4 h-4 text-emerald-500" />
                      <span>Opsi Pengiriman COD / Ambil di Toko</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {paymentConfig.channels.cod_pickup.allowCod && (
                        <button
                          type="button"
                          onClick={() => setCodFulfillmentMode('cod')}
                          className={`px-2.5 py-1 rounded-md border text-xs font-semibold cursor-pointer ${
                            codFulfillmentMode === 'cod'
                              ? 'border-emerald-500 bg-emerald-500/15 text-emerald-500'
                              : 'border-current/20'
                          }`}
                        >
                          Bayar di Tempat (COD)
                        </button>
                      )}
                      {paymentConfig.channels.cod_pickup.allowStorePickup && (
                        <button
                          type="button"
                          onClick={() => setCodFulfillmentMode('pickup')}
                          className={`px-2.5 py-1 rounded-md border text-xs font-semibold cursor-pointer ${
                            codFulfillmentMode === 'pickup'
                              ? 'border-emerald-500 bg-emerald-500/15 text-emerald-500'
                              : 'border-current/20'
                          }`}
                        >
                          Ambil di Toko (Pickup)
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] opacity-80">
                      <strong>Area / Lokasi:</strong>{' '}
                      {codFulfillmentMode === 'pickup'
                        ? paymentConfig.channels.cod_pickup.storeAddress
                        : paymentConfig.channels.cod_pickup.coverageArea}
                    </p>
                    <p className="text-[11px] opacity-75">
                      {paymentConfig.channels.cod_pickup.instructions}
                    </p>
                  </div>
                )}

                {activeChannelId === 'external_link' && (
                  <div
                    data-testid="cart-external-link-box"
                    className="p-3.5 rounded-xl border border-current/15 bg-current/[0.02] space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold flex items-center gap-1.5">
                        <Code2 className="w-4 h-4 text-emerald-500" />
                        <span>
                          {paymentConfig.channels.external_link.buttonLabel}
                        </span>
                      </span>
                      <span className="font-mono text-[10px] uppercase text-emerald-500 font-bold">
                        {paymentConfig.channels.external_link.apiConfig.apiEnabled
                          ? `${paymentConfig.channels.external_link.apiConfig.provider} API`
                          : paymentConfig.channels.external_link.providerPreset}
                      </span>
                    </div>
                    <p className="text-[11px] opacity-80 font-mono truncate">
                      {paymentConfig.channels.external_link.apiConfig.apiEnabled
                        ? paymentConfig.channels.external_link.apiConfig.apiEndpointUrl
                        : paymentConfig.channels.external_link.checkoutUrl}
                    </p>
                  </div>
                )}

                {/* Buyer Information Inputs */}
                <div className="space-y-2 pt-2 border-t border-current/10">
                  <span className="block text-xs font-bold">
                    Data Pemesan & Pengiriman
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                      placeholder="Nama Lengkap Anda"
                      className="w-full px-3 py-2 rounded-lg border border-current/20 bg-transparent text-xs"
                    />
                    <input
                      type="tel"
                      value={buyerPhone}
                      onChange={(e) => setBuyerPhone(e.target.value)}
                      placeholder={
                        paymentConfig.requireBuyerPhone
                          ? 'No. WhatsApp (Wajib, mis: 0812...)'
                          : 'No. WhatsApp (Opsional)'
                      }
                      className="w-full px-3 py-2 rounded-lg border border-current/20 bg-transparent font-mono text-xs tabular-nums"
                    />
                  </div>
                  {(paymentConfig.channels.whatsapp_checkout.askShippingAddress ||
                    activeChannelId === 'cod_pickup') && (
                    <input
                      type="text"
                      value={buyerAddress}
                      onChange={(e) => setBuyerAddress(e.target.value)}
                      placeholder="Alamat Lengkap Pengiriman / Patokan Kurir"
                      className="w-full px-3 py-2 rounded-lg border border-current/20 bg-transparent text-xs"
                    />
                  )}
                  <input
                    type="text"
                    value={buyerNote}
                    onChange={(e) => setBuyerNote(e.target.value)}
                    placeholder="Catatan pesanan (varian, ukuran, level pedas, dll.)"
                    className="w-full px-3 py-2 rounded-lg border border-current/20 bg-transparent text-xs"
                  />
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer Checkout Action */}
        {!invoiceViewOpen && (
          <div className="pt-3.5 border-t border-current/10 space-y-2.5 shrink-0">
            {paymentConfig.downPayment?.enabled && cart.length > 0 && (
              <div
                data-testid="cart-down-payment-selector"
                className="p-2.5 rounded-xl border border-current/15 bg-current/[0.03] space-y-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold">Skema Pembayaran Toko:</span>
                  <div className="inline-flex rounded-lg border border-current/20 p-0.5">
                    <button
                      type="button"
                      onClick={() => setPayWithDownPayment(false)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                        !payWithDownPayment
                          ? 'bg-emerald-600 text-white'
                          : 'opacity-75'
                      }`}
                    >
                      Bayar Lunas (100%)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPayWithDownPayment(true)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                        payWithDownPayment
                          ? 'bg-emerald-600 text-white'
                          : 'opacity-75'
                      }`}
                    >
                      Bayar DP
                    </button>
                  </div>
                </div>
                {dpBreakdown.isDpApplied && (
                  <div className="flex items-center justify-between text-[11px] pt-1 border-t border-current/10">
                    <span className="text-emerald-500 font-semibold">
                      Tagihan DP Sekarang: Rp {dpBreakdown.payableNowIdr.toLocaleString('id-ID')}
                    </span>
                    <span className="font-mono opacity-75 tabular-nums">
                      Sisa: Rp {dpBreakdown.remainingBalanceIdr.toLocaleString('id-ID')}
                    </span>
                  </div>
                )}
              </div>
            )}
            <div className="flex items-center justify-between text-sm font-semibold">
              <span>
                {dpBreakdown.isDpApplied
                  ? `Dibayar Sekarang (${dpBreakdown.dpLabel})`
                  : 'Total Pembayaran'}
              </span>
              <span className="font-mono tabular-nums text-base font-bold">
                Rp {dpBreakdown.payableNowIdr.toLocaleString('id-ID')}
              </span>
            </div>
            <button
              type="button"
              data-testid="storefront-checkout-submit-btn"
              disabled={cart.length === 0}
              onClick={handlePrimaryCheckoutAction}
              className={`w-full py-2.5 px-4 text-sm font-semibold ${radiusClass} disabled:opacity-40 cursor-pointer flex items-center justify-center gap-2`}
              style={{ backgroundColor: accent, color: accentTextColor }}
            >
              {paymentConfig.checkoutFlowMode === 'store_invoice_proof' ? (
                <>
                  <FileText className="w-4 h-4 shrink-0" />
                  <span>Terbitkan Invoice Toko & Unggah Bukti Bayar</span>
                </>
              ) : paymentConfig.checkoutFlowMode === 'direct_redirect' ? (
                <>
                  <ExternalLink className="w-4 h-4 shrink-0" />
                  <span>
                    {paymentConfig.directRedirectTarget === 'external_link'
                      ? paymentConfig.channels.external_link.buttonLabel ||
                        'Checkout via Payment Link'
                      : paymentConfig.directRedirectTarget === 'custom_api'
                        ? `Checkout via API ${paymentConfig.channels.external_link.apiConfig.provider.toUpperCase()}`
                        : 'Checkout Langsung via WhatsApp'}
                  </span>
                </>
              ) : (
                <>
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>
                    Konfirmasi Pesanan ({selectedChannelMeta?.shortBadge || 'QRIS'})
                  </span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
