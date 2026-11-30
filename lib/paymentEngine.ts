import type {
  ExternalPaymentProviderPreset,
  Language,
  MerchantBankAccount,
  MerchantCheckoutFlowMode,
  MerchantExternalApiConfig,
  MerchantPaymentChannelId,
  SitePaymentConfig,
  SiteProject,
} from './types';

export interface TripayChannelPreviewItem {
  code: string;
  name: string;
  group: 'qris' | 'virtual_account' | 'ewallet' | 'retail';
  groupLabelId: string;
  groupLabelEn: string;
  feePreview: string;
  settlement: string;
}

export const TRIPAY_AUTOMATED_CHANNEL_CATALOG: TripayChannelPreviewItem[] = [
  {
    code: 'QRIS2',
    name: 'QRIS Dinamis (All E-Wallet & M-Banking)',
    group: 'qris',
    groupLabelId: 'QRIS Otomatis',
    groupLabelEn: 'Dynamic QRIS',
    feePreview: '0.7% MDR',
    settlement: 'Instan / Callback Otomatis',
  },
  {
    code: 'BCAVA',
    name: 'BCA Virtual Account',
    group: 'virtual_account',
    groupLabelId: 'Virtual Account Bank',
    groupLabelEn: 'Bank Virtual Account',
    feePreview: 'Rp 4.000 / trx',
    settlement: 'Realtime Callback',
  },
  {
    code: 'BRIVA',
    name: 'BRI Virtual Account',
    group: 'virtual_account',
    groupLabelId: 'Virtual Account Bank',
    groupLabelEn: 'Bank Virtual Account',
    feePreview: 'Rp 3.500 / trx',
    settlement: 'Realtime Callback',
  },
  {
    code: 'MANDIRIVA',
    name: 'Mandiri Virtual Account',
    group: 'virtual_account',
    groupLabelId: 'Virtual Account Bank',
    groupLabelEn: 'Bank Virtual Account',
    feePreview: 'Rp 3.500 / trx',
    settlement: 'Realtime Callback',
  },
  {
    code: 'BNIVA',
    name: 'BNI Virtual Account',
    group: 'virtual_account',
    groupLabelId: 'Virtual Account Bank',
    groupLabelEn: 'Bank Virtual Account',
    feePreview: 'Rp 3.500 / trx',
    settlement: 'Realtime Callback',
  },
  {
    code: 'BSIVA',
    name: 'BSI Syariah Virtual Account',
    group: 'virtual_account',
    groupLabelId: 'Virtual Account Bank',
    groupLabelEn: 'Bank Virtual Account',
    feePreview: 'Rp 3.500 / trx',
    settlement: 'Realtime Callback',
  },
  {
    code: 'OVO',
    name: 'OVO Push-to-Pay',
    group: 'ewallet',
    groupLabelId: 'E-Wallet Instan',
    groupLabelEn: 'Instant E-Wallet',
    feePreview: '1.5% / trx',
    settlement: 'Realtime Callback',
  },
  {
    code: 'DANA',
    name: 'DANA Direct Checkout',
    group: 'ewallet',
    groupLabelId: 'E-Wallet Instan',
    groupLabelEn: 'Instant E-Wallet',
    feePreview: '1.5% / trx',
    settlement: 'Realtime Callback',
  },
  {
    code: 'SHOPEEPAY',
    name: 'ShopeePay JumpApp',
    group: 'ewallet',
    groupLabelId: 'E-Wallet Instan',
    groupLabelEn: 'Instant E-Wallet',
    feePreview: '2.0% / trx',
    settlement: 'Realtime Callback',
  },
  {
    code: 'ALFAMART',
    name: 'Gerai Alfamart / Indomaret',
    group: 'retail',
    groupLabelId: 'Gerai Ritel Modern',
    groupLabelEn: 'Convenience Store',
    feePreview: 'Rp 3.500 / trx',
    settlement: 'Kode Bayar Kasir',
  },
];

export interface ExternalProviderPresetMeta {
  id: ExternalPaymentProviderPreset;
  label: string;
  placeholderUrl: string;
  defaultButtonLabelId: string;
  defaultButtonLabelEn: string;
  apiProvider: MerchantExternalApiConfig['provider'];
  defaultSandboxEndpoint: string;
  defaultProdEndpoint: string;
  defaultAuthHeader: string;
  defaultChannelCode: string;
}

export const EXTERNAL_PROVIDER_PRESETS: ExternalProviderPresetMeta[] = [
  {
    id: 'tripay_direct',
    label: 'Tripay Payment Gateway (Direct API / Closed-Open Pay)',
    placeholderUrl: 'https://tripay.co.id/checkout/T0001-INV',
    defaultButtonLabelId: 'Bayar Otomatis via Tripay',
    defaultButtonLabelEn: 'Pay via Tripay Gateway',
    apiProvider: 'tripay',
    defaultSandboxEndpoint: 'https://tripay.co.id/api-sandbox/transaction/create',
    defaultProdEndpoint: 'https://tripay.co.id/api/transaction/create',
    defaultAuthHeader: 'Authorization',
    defaultChannelCode: 'QRIS2',
  },
  {
    id: 'midtrans',
    label: 'Midtrans (Payment Link / Snap API)',
    placeholderUrl: 'https://app.midtrans.com/payment-links/toko-anda',
    defaultButtonLabelId: 'Bayar via Midtrans',
    defaultButtonLabelEn: 'Pay via Midtrans',
    apiProvider: 'midtrans',
    defaultSandboxEndpoint: 'https://app.sandbox.midtrans.com/snap/v1/transactions',
    defaultProdEndpoint: 'https://app.midtrans.com/snap/v1/transactions',
    defaultAuthHeader: 'Authorization',
    defaultChannelCode: 'gopay',
  },
  {
    id: 'xendit',
    label: 'Xendit (Checkout Link / Invoice API)',
    placeholderUrl: 'https://checkout.xendit.co/web/toko-anda',
    defaultButtonLabelId: 'Bayar via Xendit Invoice',
    defaultButtonLabelEn: 'Pay via Xendit Invoice',
    apiProvider: 'xendit',
    defaultSandboxEndpoint: 'https://api.xendit.co/v2/invoices',
    defaultProdEndpoint: 'https://api.xendit.co/v2/invoices',
    defaultAuthHeader: 'Authorization',
    defaultChannelCode: 'QRIS',
  },
  {
    id: 'mayar',
    label: 'Mayar.id (Payment Link & Headless API)',
    placeholderUrl: 'https://toko.mayar.link/pl/pesanan',
    defaultButtonLabelId: 'Checkout via Mayar.id',
    defaultButtonLabelEn: 'Checkout via Mayar.id',
    apiProvider: 'mayar',
    defaultSandboxEndpoint: 'https://api.mayar.club/hl/v1/payment/create',
    defaultProdEndpoint: 'https://api.mayar.id/hl/v1/payment/create',
    defaultAuthHeader: 'Authorization',
    defaultChannelCode: 'QRIS',
  },
  {
    id: 'lynkid',
    label: 'Lynk.id Storefront Link',
    placeholderUrl: 'https://lynk.id/toko-anda',
    defaultButtonLabelId: 'Checkout via Lynk.id',
    defaultButtonLabelEn: 'Checkout via Lynk.id',
    apiProvider: 'custom_rest',
    defaultSandboxEndpoint: 'https://api.toko-anda.id/v1/checkout/session',
    defaultProdEndpoint: 'https://api.toko-anda.id/v1/checkout/session',
    defaultAuthHeader: 'X-Merchant-Token',
    defaultChannelCode: 'DEFAULT',
  },
  {
    id: 'saweria',
    label: 'Saweria / Trakteer Quick Pay',
    placeholderUrl: 'https://saweria.co/tokoanda',
    defaultButtonLabelId: 'Bayar Cepat via Saweria',
    defaultButtonLabelEn: 'Quick Pay via Saweria',
    apiProvider: 'custom_rest',
    defaultSandboxEndpoint: 'https://api.toko-anda.id/v1/checkout/session',
    defaultProdEndpoint: 'https://api.toko-anda.id/v1/checkout/session',
    defaultAuthHeader: 'X-Merchant-Token',
    defaultChannelCode: 'QRIS',
  },
  {
    id: 'custom_api',
    label: 'Custom Payment Gateway / Webhook REST API',
    placeholderUrl: 'https://pay.domain-toko.id/checkout',
    defaultButtonLabelId: 'Lanjut ke Halaman Pembayaran',
    defaultButtonLabelEn: 'Proceed to Payment Page',
    apiProvider: 'custom_rest',
    defaultSandboxEndpoint: 'https://sandbox-api.domain-toko.id/v1/orders',
    defaultProdEndpoint: 'https://api.domain-toko.id/v1/orders',
    defaultAuthHeader: 'X-API-Key',
    defaultChannelCode: 'QRIS',
  },
];

export function sanitizeWhatsappNumber(raw: string | undefined | null): string {
  if (!raw || typeof raw !== 'string') return '';
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('08')) {
    return `62${digits.slice(1)}`.slice(0, 16);
  }
  if (digits.startsWith('8')) {
    return `62${digits}`.slice(0, 16);
  }
  return digits.slice(0, 16);
}

export function sanitizeExternalPaymentUrl(raw: string | undefined | null): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return '';
    const host = parsed.hostname.toLowerCase();
    // Block localhost, loopback, or private IP targets
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

export function sanitizeQrisImageUrl(raw: string | undefined | null): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/assets/') || trimmed.startsWith('/api/media/')) {
    return trimmed;
  }
  if (/^data:image\/(png|jpeg|jpg|webp|avif);base64,[a-zA-Z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith('data:image/svg+xml;utf8,')) {
    const lower = trimmed.toLowerCase();
    if (lower.includes('<script') || lower.includes('onload=') || lower.includes('javascript:')) {
      return '';
    }
    return trimmed;
  }
  return sanitizeExternalPaymentUrl(trimmed);
}

export function buildDefaultQrisSvgDataUri(merchantName: string, nmid: string): string {
  const safeName = (merchantName || 'Merchant VZ Business')
    .replace(/[<>&"']/g, '')
    .slice(0, 28);
  const safeNmid = (nmid || 'ID1026008899123').replace(/[<>&"']/g, '').slice(0, 24);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 320" width="280" height="320"><rect width="280" height="320" rx="16" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="4"/><rect x="16" y="14" width="248" height="38" rx="8" fill="#0F172A"/><text x="28" y="38" font-family="monospace" font-weight="bold" font-size="14" fill="#FFFFFF">QRIS · STANDAR PEMBAYARAN</text><text x="140" y="72" text-anchor="middle" font-family="sans-serif" font-weight="bold" font-size="14" fill="#0F172A">${safeName}</text><text x="140" y="88" text-anchor="middle" font-family="monospace" font-size="10" fill="#475569">NMID: ${safeNmid}</text><rect x="50" y="102" width="180" height="180" rx="10" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="2"/><rect x="64" y="116" width="44" height="44" fill="none" stroke="#0F172A" stroke-width="6"/><rect x="76" y="128" width="20" height="20" fill="#0F172A"/><rect x="172" y="116" width="44" height="44" fill="none" stroke="#0F172A" stroke-width="6"/><rect x="184" y="128" width="20" height="20" fill="#0F172A"/><rect x="64" y="224" width="44" height="44" fill="none" stroke="#0F172A" stroke-width="6"/><rect x="76" y="236" width="20" height="20" fill="#0F172A"/><rect x="122" y="122" width="12" height="12" fill="#0F172A"/><rect x="142" y="122" width="12" height="26" fill="#0F172A"/><rect x="122" y="150" width="36" height="12" fill="#0F172A"/><rect x="120" y="172" width="40" height="40" rx="6" fill="#059669"/><text x="140" y="196" text-anchor="middle" font-family="monospace" font-weight="bold" font-size="11" fill="#FFFFFF">QRIS</text><rect x="68" y="174" width="36" height="12" fill="#0F172A"/><rect x="68" y="196" width="20" height="16" fill="#0F172A"/><rect x="174" y="174" width="16" height="36" fill="#0F172A"/><rect x="198" y="182" width="16" height="28" fill="#0F172A"/><rect x="122" y="224" width="24" height="14" fill="#0F172A"/><rect x="156" y="224" width="14" height="40" fill="#0F172A"/><rect x="180" y="236" width="32" height="14" fill="#0F172A"/><rect x="122" y="250" width="26" height="16" fill="#0F172A"/><rect x="184" y="256" width="28" height="12" fill="#0F172A"/><text x="140" y="304" text-anchor="middle" font-family="sans-serif" font-size="10" fill="#64748B">Pindai dengan M-Banking / GoPay / OVO / DANA</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function getDefaultSitePaymentConfig(site?: Partial<SiteProject>): SitePaymentConfig {
  const storeName = site?.name?.trim() || 'Toko VZ Business';
  const hostname = site?.hostname?.trim() || 'toko.jajanan.online';
  const slugUpper = (site?.slug || 'TOKO')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 8) || 'TOKO';

  return {
    checkoutFlowMode: 'modal_assisted',
    directRedirectTarget: 'whatsapp',
    defaultChannel: 'qris_static',
    invoicePrefix: `INV-${slugUpper}`,
    requireBuyerPhone: true,
    channels: {
      vz_pay_tripay: {
        enabled: false,
        waitlistJoined: true,
        merchantRefPrefix: `VZP-${slugUpper}`,
        selectedTripayChannels: ['QRIS2', 'BCAVA', 'BRIVA', 'MANDIRIVA', 'BNIVA', 'OVO', 'DANA', 'SHOPEEPAY'],
        autoCallbackWebhook: true,
      },
      qris_static: {
        enabled: true,
        merchantName: storeName,
        nmid: `ID1026${slugUpper.padEnd(8, '0').slice(0, 8)}`,
        qrisImageUrl: '',
        instructions:
          'Pindai kode QRIS di atas melalui aplikasi M-Banking (BCA, Mandiri, BRI, BNI, BSI) atau E-Wallet (GoPay, OVO, DANA, ShopeePay), masukkan nominal sesuai Total Pembayaran, lalu simpan bukti transaksi.',
      },
      bank_transfer: {
        enabled: true,
        accounts: [
          {
            id: 'acc_bca_1',
            providerType: 'bank',
            bankName: 'Bank BCA',
            accountNumber: '7410889921',
            accountHolder: storeName,
            note: 'Transfer sesuai nominal tagihan',
          },
          {
            id: 'acc_dana_1',
            providerType: 'ewallet',
            bankName: 'DANA / GoPay / OVO',
            accountNumber: '081288990011',
            accountHolder: storeName,
            note: 'E-Wallet Resmi Toko',
          },
        ],
        instructions:
          'Silakan transfer ke salah satu nomor rekening atau e-wallet resmi toko di atas, lalu konfirmasi pesanan Anda.',
      },
      whatsapp_checkout: {
        enabled: true,
        whatsappNumber: '6281288990011',
        adminName: `Admin ${storeName}`,
        greetingTemplate: `Halo Admin ${storeName}, saya ingin memesan produk dari ${hostname}:`,
        askShippingAddress: true,
      },
      external_link: {
        enabled: false,
        providerPreset: 'tripay_direct',
        checkoutUrl: `https://pay.vz.gay/checkout/${encodeURIComponent(hostname)}`,
        buttonLabel: 'Lanjut ke Payment Link / Gateway',
        openInNewTab: true,
        apiConfig: {
          apiEnabled: false,
          provider: 'tripay',
          environment: 'sandbox',
          apiEndpointUrl: 'https://tripay.co.id/api-sandbox/transaction/create',
          merchantCode: `T-${slugUpper}`,
          publicClientKey: '',
          authHeaderName: 'Authorization',
          paymentChannelCode: 'QRIS2',
          callbackWebhookUrl: `https://${hostname}/api/payment/callback`,
          returnRedirectUrl: `https://${hostname}/?checkout=paid`,
          customHeadersJson: '{"X-VZ-Merchant-Host": "' + hostname + '"}',
        },
      },
      cod_pickup: {
        enabled: true,
        allowCod: true,
        allowStorePickup: true,
        coverageArea: 'Pengiriman Kurir Instan Dalam Kota & Ambil Langsung di Outlet',
        storeAddress: `Outlet Resmi ${storeName} (${hostname})`,
        instructions:
          'Siapkan uang pas saat kurir tiba di alamat tujuan atau tunjukkan kode invoice saat mengambil pesanan di toko.',
      },
    },
    dynamicQris: {
      enabled: false,
      staticPayload: '',
      feeType: 'none',
      feeValue: 0,
    },
    downPayment: {
      enabled: false,
      mode: 'percentage',
      percentage: 50,
      fixedAmountIdr: 50000,
      minOrderIdr: 100000,
      label: 'DP 50% (Uang Muka Reservasi / Pesanan)',
    },
    whatsappGateway: {
      provider: 'direct_wa_me',
      apiEndpointUrl: 'https://api.fonnte.com/send',
      apiTokenPreview: '',
      senderNumber: '6281288990011',
      autoSendReminder: true,
      reminderTemplate:
        'Halo {name}, ini pengingat ramah untuk Invoice *{invoice}* di *{store}* ({host}). Tagihan saat ini: *Rp {amount}*. Silakan selesaikan pembayaran atau kirim bukti bayar Anda. Terima kasih!',
    },
  };
}

export function normalizeSitePaymentConfig(
  raw: Partial<SitePaymentConfig> | undefined | null,
  site?: Partial<SiteProject>
): SitePaymentConfig {
  const defaults = getDefaultSitePaymentConfig(site);
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }

  const flowMode: MerchantCheckoutFlowMode =
    raw.checkoutFlowMode === 'direct_redirect' ||
    raw.checkoutFlowMode === 'store_invoice_proof' ||
    raw.checkoutFlowMode === 'modal_assisted'
      ? raw.checkoutFlowMode
      : defaults.checkoutFlowMode;

  const redirectTarget =
    raw.directRedirectTarget === 'external_link' ||
    raw.directRedirectTarget === 'custom_api' ||
    raw.directRedirectTarget === 'whatsapp'
      ? raw.directRedirectTarget
      : defaults.directRedirectTarget;

  const rawChannels = (raw.channels || {}) as Partial<SitePaymentConfig['channels']>;

  const rawAccounts = Array.isArray(rawChannels.bank_transfer?.accounts)
    ? rawChannels.bank_transfer.accounts
    : defaults.channels.bank_transfer.accounts;

  const accounts: MerchantBankAccount[] = rawAccounts
    .filter((acc) => acc && typeof acc === 'object')
    .slice(0, 12)
    .map((acc, idx) => ({
      id: (acc.id || `acc_${idx + 1}`).toString().slice(0, 40),
      providerType: acc.providerType === 'ewallet' ? 'ewallet' : 'bank',
      bankName: (acc.bankName || 'Bank / E-Wallet').toString().trim().slice(0, 60),
      accountNumber: (acc.accountNumber || '').toString().replace(/[^\d\- +]/g, '').trim().slice(0, 40),
      accountHolder: (acc.accountHolder || defaults.channels.qris_static.merchantName)
        .toString()
        .trim()
        .slice(0, 80),
      note: acc.note ? acc.note.toString().trim().slice(0, 120) : undefined,
    }));

  const rawApi = rawChannels.external_link?.apiConfig;
  const defApi = defaults.channels.external_link.apiConfig;

  const normalizedApi: MerchantExternalApiConfig = {
    apiEnabled: Boolean(rawApi?.apiEnabled ?? defApi.apiEnabled),
    provider:
      rawApi?.provider === 'midtrans' ||
      rawApi?.provider === 'xendit' ||
      rawApi?.provider === 'mayar' ||
      rawApi?.provider === 'custom_rest' ||
      rawApi?.provider === 'tripay'
        ? rawApi.provider
        : defApi.provider,
    environment: rawApi?.environment === 'production' ? 'production' : 'sandbox',
    apiEndpointUrl:
      sanitizeExternalPaymentUrl(rawApi?.apiEndpointUrl) || defApi.apiEndpointUrl,
    merchantCode: (rawApi?.merchantCode ?? defApi.merchantCode).toString().trim().slice(0, 64),
    publicClientKey: (rawApi?.publicClientKey ?? defApi.publicClientKey)
      .toString()
      .trim()
      .slice(0, 128),
    authHeaderName:
      (rawApi?.authHeaderName || defApi.authHeaderName)
        .toString()
        .replace(/[^a-zA-Z0-9\-_]/g, '')
        .slice(0, 48) || 'Authorization',
    paymentChannelCode:
      (rawApi?.paymentChannelCode || defApi.paymentChannelCode)
        .toString()
        .trim()
        .slice(0, 32) || 'QRIS2',
    callbackWebhookUrl:
      sanitizeExternalPaymentUrl(rawApi?.callbackWebhookUrl) || defApi.callbackWebhookUrl,
    returnRedirectUrl:
      sanitizeExternalPaymentUrl(rawApi?.returnRedirectUrl) || defApi.returnRedirectUrl,
    customHeadersJson: (rawApi?.customHeadersJson ?? defApi.customHeadersJson ?? '')
      .toString()
      .slice(0, 600),
  };

  return {
    checkoutFlowMode: flowMode,
    directRedirectTarget: redirectTarget,
    defaultChannel:
      raw.defaultChannel === 'qris_static' ||
      raw.defaultChannel === 'bank_transfer' ||
      raw.defaultChannel === 'whatsapp_checkout' ||
      raw.defaultChannel === 'external_link' ||
      raw.defaultChannel === 'cod_pickup' ||
      raw.defaultChannel === 'vz_pay_tripay'
        ? raw.defaultChannel
        : defaults.defaultChannel,
    invoicePrefix:
      (raw.invoicePrefix || defaults.invoicePrefix)
        .toString()
        .toUpperCase()
        .replace(/[^A-Z0-9\-]/g, '')
        .slice(0, 20) || 'INV',
    requireBuyerPhone:
      typeof raw.requireBuyerPhone === 'boolean'
        ? raw.requireBuyerPhone
        : defaults.requireBuyerPhone,
    channels: {
      vz_pay_tripay: {
        // VZ Pay is Coming Soon; keep waitlist/channel preferences persisted
        enabled: Boolean(rawChannels.vz_pay_tripay?.enabled ?? false),
        waitlistJoined: Boolean(
          rawChannels.vz_pay_tripay?.waitlistJoined ??
            defaults.channels.vz_pay_tripay.waitlistJoined
        ),
        merchantRefPrefix: (
          rawChannels.vz_pay_tripay?.merchantRefPrefix ||
          defaults.channels.vz_pay_tripay.merchantRefPrefix
        )
          .toString()
          .trim()
          .slice(0, 24),
        selectedTripayChannels: Array.isArray(
          rawChannels.vz_pay_tripay?.selectedTripayChannels
        )
          ? rawChannels.vz_pay_tripay.selectedTripayChannels
              .map((c) => String(c).trim())
              .filter(Boolean)
          : defaults.channels.vz_pay_tripay.selectedTripayChannels,
        autoCallbackWebhook: Boolean(
          rawChannels.vz_pay_tripay?.autoCallbackWebhook ?? true
        ),
      },
      qris_static: {
        enabled: Boolean(
          rawChannels.qris_static?.enabled ?? defaults.channels.qris_static.enabled
        ),
        merchantName: (
          rawChannels.qris_static?.merchantName ?? defaults.channels.qris_static.merchantName
        )
          .toString()
          .trim()
          .slice(0, 80),
        nmid: (rawChannels.qris_static?.nmid ?? defaults.channels.qris_static.nmid)
          .toString()
          .trim()
          .slice(0, 40),
        qrisImageUrl: sanitizeQrisImageUrl(rawChannels.qris_static?.qrisImageUrl),
        instructions: (
          rawChannels.qris_static?.instructions ?? defaults.channels.qris_static.instructions
        )
          .toString()
          .trim()
          .slice(0, 400),
      },
      bank_transfer: {
        enabled: Boolean(
          rawChannels.bank_transfer?.enabled ?? defaults.channels.bank_transfer.enabled
        ),
        accounts,
        instructions: (
          rawChannels.bank_transfer?.instructions ??
          defaults.channels.bank_transfer.instructions
        )
          .toString()
          .trim()
          .slice(0, 400),
      },
      whatsapp_checkout: {
        enabled: Boolean(
          rawChannels.whatsapp_checkout?.enabled ??
            defaults.channels.whatsapp_checkout.enabled
        ),
        whatsappNumber:
          sanitizeWhatsappNumber(rawChannels.whatsapp_checkout?.whatsappNumber) ||
          defaults.channels.whatsapp_checkout.whatsappNumber,
        adminName: (
          rawChannels.whatsapp_checkout?.adminName ??
          defaults.channels.whatsapp_checkout.adminName
        )
          .toString()
          .trim()
          .slice(0, 60),
        greetingTemplate: (
          rawChannels.whatsapp_checkout?.greetingTemplate ??
          defaults.channels.whatsapp_checkout.greetingTemplate
        )
          .toString()
          .trim()
          .slice(0, 240),
        askShippingAddress: Boolean(
          rawChannels.whatsapp_checkout?.askShippingAddress ??
            defaults.channels.whatsapp_checkout.askShippingAddress
        ),
      },
      external_link: {
        enabled: Boolean(
          rawChannels.external_link?.enabled ?? defaults.channels.external_link.enabled
        ),
        providerPreset:
          rawChannels.external_link?.providerPreset ||
          defaults.channels.external_link.providerPreset,
        checkoutUrl:
          sanitizeExternalPaymentUrl(rawChannels.external_link?.checkoutUrl) ||
          defaults.channels.external_link.checkoutUrl,
        buttonLabel: (
          rawChannels.external_link?.buttonLabel ||
          defaults.channels.external_link.buttonLabel
        )
          .toString()
          .trim()
          .slice(0, 60),
        openInNewTab: Boolean(
          rawChannels.external_link?.openInNewTab ??
            defaults.channels.external_link.openInNewTab
        ),
        apiConfig: normalizedApi,
      },
      cod_pickup: {
        enabled: Boolean(
          rawChannels.cod_pickup?.enabled ?? defaults.channels.cod_pickup.enabled
        ),
        allowCod: Boolean(
          rawChannels.cod_pickup?.allowCod ?? defaults.channels.cod_pickup.allowCod
        ),
        allowStorePickup: Boolean(
          rawChannels.cod_pickup?.allowStorePickup ??
            defaults.channels.cod_pickup.allowStorePickup
        ),
        coverageArea: (
          rawChannels.cod_pickup?.coverageArea ??
          defaults.channels.cod_pickup.coverageArea
        )
          .toString()
          .trim()
          .slice(0, 160),
        storeAddress: (
          rawChannels.cod_pickup?.storeAddress ??
          defaults.channels.cod_pickup.storeAddress
        )
          .toString()
          .trim()
          .slice(0, 200),
        instructions: (
          rawChannels.cod_pickup?.instructions ??
          defaults.channels.cod_pickup.instructions
        )
          .toString()
          .trim()
          .slice(0, 400),
      },
    },
    dynamicQris: {
      enabled: Boolean(raw.dynamicQris?.enabled ?? defaults.dynamicQris?.enabled ?? false),
      staticPayload: (raw.dynamicQris?.staticPayload ?? '')
        .toString()
        .trim()
        .slice(0, 600),
      feeType:
        raw.dynamicQris?.feeType === 'fixed_idr' ||
        raw.dynamicQris?.feeType === 'percent'
          ? raw.dynamicQris.feeType
          : 'none',
      feeValue: Math.max(0, Number(raw.dynamicQris?.feeValue) || 0),
    },
    downPayment: {
      enabled: Boolean(raw.downPayment?.enabled ?? defaults.downPayment?.enabled ?? false),
      mode: raw.downPayment?.mode === 'fixed_idr' ? 'fixed_idr' : 'percentage',
      percentage: Math.min(
        95,
        Math.max(5, Math.round(Number(raw.downPayment?.percentage) || 50))
      ),
      fixedAmountIdr: Math.max(
        1000,
        Math.round(Number(raw.downPayment?.fixedAmountIdr) || 50000)
      ),
      minOrderIdr: Math.max(0, Math.round(Number(raw.downPayment?.minOrderIdr) || 0)),
      label: (
        raw.downPayment?.label ||
        defaults.downPayment?.label ||
        'DP 50% (Uang Muka)'
      )
        .toString()
        .trim()
        .slice(0, 80),
    },
    whatsappGateway: {
      provider:
        raw.whatsappGateway?.provider === 'fonnte' ||
        raw.whatsappGateway?.provider === 'wablas' ||
        raw.whatsappGateway?.provider === 'wa_cloud_api'
          ? raw.whatsappGateway.provider
          : 'direct_wa_me',
      apiEndpointUrl:
        sanitizeExternalPaymentUrl(raw.whatsappGateway?.apiEndpointUrl) ||
        defaults.whatsappGateway?.apiEndpointUrl ||
        'https://api.fonnte.com/send',
      apiTokenPreview: (raw.whatsappGateway?.apiTokenPreview ?? '')
        .toString()
        .trim()
        .slice(0, 80),
      senderNumber:
        sanitizeWhatsappNumber(raw.whatsappGateway?.senderNumber) ||
        defaults.whatsappGateway?.senderNumber ||
        '6281288990011',
      autoSendReminder: Boolean(raw.whatsappGateway?.autoSendReminder ?? true),
      reminderTemplate: (
        raw.whatsappGateway?.reminderTemplate ||
        defaults.whatsappGateway?.reminderTemplate ||
        ''
      )
        .toString()
        .trim()
        .slice(0, 480),
    },
  };
}

export interface ActivePaymentChannelOption {
  id: Exclude<MerchantPaymentChannelId, 'vz_pay_tripay'>;
  labelId: string;
  labelEn: string;
  shortBadge: string;
  descriptionId: string;
  descriptionEn: string;
}

export function getEnabledPaymentChannels(
  config: SitePaymentConfig
): ActivePaymentChannelOption[] {
  const list: ActivePaymentChannelOption[] = [];

  if (config.channels.qris_static.enabled) {
    list.push({
      id: 'qris_static',
      labelId: 'QRIS Statis Toko',
      labelEn: 'Store Static QRIS',
      shortBadge: 'QRIS',
      descriptionId: `Pindai QRIS resmi ${config.channels.qris_static.merchantName}`,
      descriptionEn: `Scan official QRIS of ${config.channels.qris_static.merchantName}`,
    });
  }

  if (config.channels.bank_transfer.enabled && config.channels.bank_transfer.accounts.length > 0) {
    const bankNames = config.channels.bank_transfer.accounts
      .map((a) => a.bankName)
      .slice(0, 3)
      .join(', ');
    list.push({
      id: 'bank_transfer',
      labelId: 'Transfer Bank & E-Wallet Manual',
      labelEn: 'Manual Bank & E-Wallet Transfer',
      shortBadge: 'TRANSFER',
      descriptionId: `Rekening / E-Wallet: ${bankNames}`,
      descriptionEn: `Bank / E-Wallet: ${bankNames}`,
    });
  }

  if (config.channels.whatsapp_checkout.enabled) {
    list.push({
      id: 'whatsapp_checkout',
      labelId: 'Checkout via WhatsApp Admin',
      labelEn: 'Checkout via WhatsApp Admin',
      shortBadge: 'WHATSAPP',
      descriptionId: `Kirim ringkasan pesanan ke ${config.channels.whatsapp_checkout.adminName}`,
      descriptionEn: `Send itemized order to ${config.channels.whatsapp_checkout.adminName}`,
    });
  }

  if (config.channels.external_link.enabled) {
    const hasApi = config.channels.external_link.apiConfig.apiEnabled;
    list.push({
      id: 'external_link',
      labelId: config.channels.external_link.buttonLabel || 'Tautan Pembayaran & API Gateway',
      labelEn: config.channels.external_link.buttonLabel || 'External Payment Link & API',
      shortBadge: hasApi
        ? `API:${config.channels.external_link.apiConfig.provider.toUpperCase()}`
        : 'PAYMENT LINK',
      descriptionId: hasApi
        ? `Integrasi API ${config.channels.external_link.apiConfig.provider.toUpperCase()} (${config.channels.external_link.apiConfig.paymentChannelCode})`
        : `Bayar melalui ${config.channels.external_link.providerPreset.toUpperCase()}`,
      descriptionEn: hasApi
        ? `API Integration ${config.channels.external_link.apiConfig.provider.toUpperCase()}`
        : `Pay via ${config.channels.external_link.providerPreset.toUpperCase()}`,
    });
  }

  if (config.channels.cod_pickup.enabled) {
    const modeLabel =
      config.channels.cod_pickup.allowCod && config.channels.cod_pickup.allowStorePickup
        ? 'Bayar di Tempat (COD) / Ambil di Toko'
        : config.channels.cod_pickup.allowStorePickup
          ? 'Ambil Langsung di Toko (Pickup)'
          : 'Bayar di Tempat (COD)';
    list.push({
      id: 'cod_pickup',
      labelId: modeLabel,
      labelEn: 'Cash on Delivery (COD) / Store Pickup',
      shortBadge: 'COD / PICKUP',
      descriptionId: config.channels.cod_pickup.coverageArea,
      descriptionEn: config.channels.cod_pickup.coverageArea,
    });
  }

  // Fallback to QRIS Static if merchant disabled all 5 active channels
  if (list.length === 0) {
    list.push({
      id: 'qris_static',
      labelId: 'QRIS Statis Toko',
      labelEn: 'Store Static QRIS',
      shortBadge: 'QRIS',
      descriptionId: `Pindai QRIS resmi ${config.channels.qris_static.merchantName}`,
      descriptionEn: `Scan official QRIS of ${config.channels.qris_static.merchantName}`,
    });
  }

  return list;
}

export function generateStoreInvoiceNumber(
  prefix = 'INV',
  hostname = 'toko.jajanan.online',
  now: Date = new Date()
): string {
  const cleanPrefix =
    prefix
      .toUpperCase()
      .replace(/[^A-Z0-9\-]/g, '')
      .slice(0, 16) || 'INV';
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hostHash = hostname
    .split('.')[0]
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4) || 'VZ';
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${cleanPrefix}-${hostHash}-${y}${m}${d}-${rand}`;
}

export function buildWhatsappCheckoutUrl(params: {
  config: SitePaymentConfig;
  siteName: string;
  siteHostname: string;
  items: Array<{ name: string; sku?: string; qty: number; priceIdr: number }>;
  buyerName: string;
  buyerPhone?: string;
  buyerAddress?: string;
  buyerNote?: string;
  selectedMethodLabel: string;
  invoiceNumber: string;
  proofRef?: string;
  lang?: Language;
}): { url: string; messageText: string } {
  const waNumber =
    sanitizeWhatsappNumber(params.config.channels.whatsapp_checkout.whatsappNumber) ||
    '6281288990011';

  const greeting =
    params.config.channels.whatsapp_checkout.greetingTemplate?.trim() ||
    `Halo Admin ${params.siteName}, saya ingin memesan produk dari ${params.siteHostname}:`;

  const totalIdr = params.items.reduce(
    (acc, item) => acc + item.priceIdr * item.qty,
    0
  );

  const lines: string[] = [
    greeting,
    '',
    `*No. Invoice:* ${params.invoiceNumber}`,
    `*Toko:* ${params.siteName} (${params.siteHostname})`,
    '',
    '*Rincian Pesanan:*',
  ];

  params.items.forEach((item, index) => {
    const subTotal = item.priceIdr * item.qty;
    const skuTag = item.sku ? ` [${item.sku}]` : '';
    lines.push(
      `${index + 1}. ${item.name}${skuTag} — ${item.qty} x Rp ${item.priceIdr.toLocaleString('id-ID')} = Rp ${subTotal.toLocaleString('id-ID')}`
    );
  });

  lines.push('');
  lines.push(`*Total Pembayaran:* Rp ${totalIdr.toLocaleString('id-ID')}`);
  lines.push(`*Metode Pembayaran:* ${params.selectedMethodLabel}`);

  if (params.buyerName.trim()) {
    lines.push(`*Nama Pembeli:* ${params.buyerName.trim()}`);
  }
  if (params.buyerPhone?.trim()) {
    lines.push(`*No. HP/WA:* ${params.buyerPhone.trim()}`);
  }
  if (params.buyerAddress?.trim()) {
    lines.push(`*Alamat / Pengambilan:* ${params.buyerAddress.trim()}`);
  }
  if (params.buyerNote?.trim()) {
    lines.push(`*Catatan:* ${params.buyerNote.trim()}`);
  }
  if (params.proofRef?.trim()) {
    lines.push(`*Bukti / Referensi Bayar:* ${params.proofRef.trim()}`);
  }

  const messageText = lines.join('\n');
  const url = `https://wa.me/${waNumber}?text=${encodeURIComponent(messageText)}`;
  return { url, messageText };
}

export function buildExternalApiCheckoutPayload(params: {
  config: SitePaymentConfig;
  siteHostname: string;
  siteName: string;
  invoiceNumber: string;
  items: Array<{ sku: string; name: string; priceIdr: number; qty: number }>;
  buyerName: string;
  buyerPhone: string;
  buyerEmail?: string;
}): {
  endpointUrl: string;
  provider: MerchantExternalApiConfig['provider'];
  environment: MerchantExternalApiConfig['environment'];
  headersPreview: Record<string, string>;
  bodyPayload: Record<string, unknown>;
} {
  const apiCfg = params.config.channels.external_link.apiConfig;
  const totalAmount = params.items.reduce(
    (sum, item) => sum + item.priceIdr * item.qty,
    0
  );

  const maskedKey = apiCfg.publicClientKey
    ? `${apiCfg.publicClientKey.slice(0, 6)}...${apiCfg.publicClientKey.slice(-4)}`
    : 'Bearer <CLIENT_TOKEN>';

  const headersPreview: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    [apiCfg.authHeaderName || 'Authorization']:
      apiCfg.authHeaderName.toLowerCase() === 'authorization' &&
      !maskedKey.toLowerCase().startsWith('bearer ')
        ? `Bearer ${maskedKey}`
        : maskedKey,
    'X-VZ-Store-Hostname': params.siteHostname,
  };

  if (apiCfg.customHeadersJson?.trim()) {
    try {
      const parsedHeaders = JSON.parse(apiCfg.customHeadersJson);
      if (parsedHeaders && typeof parsedHeaders === 'object' && !Array.isArray(parsedHeaders)) {
        for (const [k, v] of Object.entries(parsedHeaders)) {
          if (typeof k === 'string' && typeof v === 'string' && k.trim()) {
            headersPreview[k.trim()] = v.trim();
          }
        }
      }
    } catch {
      // Ignore malformed custom header JSON in preview
    }
  }

  const orderItems = params.items.map((it) => ({
    sku: it.sku || 'ITEM-01',
    name: it.name,
    price: it.priceIdr,
    quantity: it.qty,
    subtotal: it.priceIdr * it.qty,
  }));

  let bodyPayload: Record<string, unknown>;

  if (apiCfg.provider === 'tripay') {
    bodyPayload = {
      method: apiCfg.paymentChannelCode || 'QRIS2',
      merchant_ref: params.invoiceNumber,
      merchant_code: apiCfg.merchantCode || 'T-VZSTORE',
      amount: totalAmount,
      customer_name: params.buyerName || 'Pelanggan Toko',
      customer_email: params.buyerEmail || `buyer@${params.siteHostname}`,
      customer_phone: sanitizeWhatsappNumber(params.buyerPhone) || '6281200000000',
      order_items: orderItems,
      callback_url:
        apiCfg.callbackWebhookUrl || `https://${params.siteHostname}/api/payment/callback`,
      return_url:
        apiCfg.returnRedirectUrl || `https://${params.siteHostname}/?invoice=${params.invoiceNumber}`,
      expired_time: Math.floor(Date.now() / 1000) + 24 * 3600,
    };
  } else if (apiCfg.provider === 'midtrans') {
    bodyPayload = {
      transaction_details: {
        order_id: params.invoiceNumber,
        gross_amount: totalAmount,
      },
      item_details: orderItems.map((it) => ({
        id: it.sku,
        name: it.name,
        price: it.price,
        quantity: it.quantity,
      })),
      customer_details: {
        first_name: params.buyerName || 'Pelanggan Toko',
        email: params.buyerEmail || `buyer@${params.siteHostname}`,
        phone: sanitizeWhatsappNumber(params.buyerPhone) || '6281200000000',
      },
       enabled_payments: [apiCfg.paymentChannelCode || 'gopay', 'qris'],
      callbacks: {
        finish:
          apiCfg.returnRedirectUrl || `https://${params.siteHostname}/?invoice=${params.invoiceNumber}`,
      },
    };
  } else if (apiCfg.provider === 'xendit') {
    bodyPayload = {
      external_id: params.invoiceNumber,
      amount: totalAmount,
      currency: 'IDR',
      description: `Pesanan ${params.siteName} (${params.invoiceNumber})`,
      customer: {
        given_names: params.buyerName || 'Pelanggan Toko',
        mobile_number: sanitizeWhatsappNumber(params.buyerPhone) || '6281200000000',
      },
      items: orderItems,
      success_redirect_url:
        apiCfg.returnRedirectUrl || `https://${params.siteHostname}/?invoice=${params.invoiceNumber}`,
      payment_methods: [apiCfg.paymentChannelCode || 'QRIS'],
    };
  } else {
    bodyPayload = {
      provider: apiCfg.provider,
      environment: apiCfg.environment,
      merchantCode: apiCfg.merchantCode,
      invoiceNumber: params.invoiceNumber,
      storeHostname: params.siteHostname,
      paymentChannel: apiCfg.paymentChannelCode,
      amountIdr: totalAmount,
      customer: {
        name: params.buyerName || 'Pelanggan Toko',
        phone: sanitizeWhatsappNumber(params.buyerPhone) || '6281200000000',
      },
      items: orderItems,
      callbackWebhookUrl: apiCfg.callbackWebhookUrl,
      returnRedirectUrl: apiCfg.returnRedirectUrl,
    };
  }

  return {
    endpointUrl:
      sanitizeExternalPaymentUrl(apiCfg.apiEndpointUrl) ||
      'https://tripay.co.id/api-sandbox/transaction/create',
    provider: apiCfg.provider,
    environment: apiCfg.environment,
    headersPreview,
    bodyPayload,
  };
}
