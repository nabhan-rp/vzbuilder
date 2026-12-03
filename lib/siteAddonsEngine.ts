import { ensureUniquePostSlug } from './safeMarkdown';
import { sanitizeSlug } from './domainRules';
import { sanitizeWhatsappNumber } from './paymentEngine';
import type {
  AdvancedDesignConfig,
  BlogPost,
  FlipbookSoundEffect,
  MerchantDownPaymentConfig,
  MerchantDynamicQrisConfig,
  MerchantWhatsappGatewayConfig,
  MultiCdnProviderId,
  SiteAddonsConfig,
  SiteBackupMode,
  SiteBlock,
  SiteBlockItem,
  SiteProject,
  SiteReaderReviewEntry,
  SiteRestApiEndpointKey,
  SiteSupportTicketEntry,
  SiteThemeConfig,
  WhatsappGatewayProvider,
} from './types';

// ============================================================================
// 1. EMVCo QRIS DYNAMIC PAYLOAD & CRC-16/CCITT-FALSE ENGINE (From LensaStudio)
// ============================================================================

/**
 * Computes EMVCo-compliant CRC-16/CCITT-FALSE checksum:
 * Polynomial: 0x1021, Initial Value: 0xFFFF, No final XOR.
 * Returns a 4-character uppercase hexadecimal string (e.g., "A1B2").
 */
export function computeCrc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= (payload.charCodeAt(i) & 0xff) << 8;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function formatEmvTag(tag: string, value: string): string {
  const cleanVal = value || '';
  const len = String(cleanVal.length).padStart(2, '0');
  return `${tag}${len}${cleanVal}`;
}

/**
 * Synthesizes a valid baseline EMVCo Static QRIS payload for a merchant
 * when the merchant hasn't pasted a raw QRIS string yet.
 */
export function buildStandardStaticQrisPayload(
  merchantName: string,
  nmid = 'ID1026008899123',
  city = 'JAKARTA'
): string {
  const safeName =
    (merchantName || 'TOKO VZ BUSINESS')
      .replace(/[^a-zA-Z0-9 .\-_]/g, '')
      .trim()
      .toUpperCase()
      .slice(0, 25) || 'TOKO VZ BUSINESS';
  const safeNmid =
    (nmid || 'ID1026008899123')
      .replace(/[^a-zA-Z0-9]/g, '')
      .toUpperCase()
      .slice(0, 20) || 'ID1026008899123';
  const safeCity =
    (city || 'JAKARTA')
      .replace(/[^a-zA-Z0-9 ]/g, '')
      .trim()
      .toUpperCase()
      .slice(0, 15) || 'JAKARTA';

  const mai51Inner =
    formatEmvTag('00', 'ID.CO.QRIS.WWW') +
    formatEmvTag('02', safeNmid) +
    formatEmvTag('03', 'UMI');

  const bodyWithoutCrc =
    '000201' +
    '010211' +
    formatEmvTag('51', mai51Inner) +
    '52045999' +
    '5303360' +
    '5802ID' +
    formatEmvTag('59', safeName) +
    formatEmvTag('60', safeCity) +
    '6304';

  const crc = computeCrc16Ccitt(bodyWithoutCrc);
  return `${bodyWithoutCrc}${crc}`;
}

export function verifyQrisCrc16(rawPayload: string): boolean {
  const trimmed = (rawPayload || '').trim();
  if (trimmed.length < 16 || !trimmed.startsWith('000201')) return false;
  const crcTagIdx = trimmed.lastIndexOf('6304');
  if (crcTagIdx === -1 || crcTagIdx !== trimmed.length - 8) return false;
  const dataPart = trimmed.slice(0, crcTagIdx + 4);
  const expectedCrc = trimmed.slice(crcTagIdx + 4).toUpperCase();
  return computeCrc16Ccitt(dataPart) === expectedCrc;
}

/**
 * Converts a Static EMVCo QRIS payload (010211) into a Dynamic EMVCo QRIS payload (010212)
 * with Tag 54 (Transaction Amount) and optional Tag 55 (Fee/Tip) injected,
 * then recalculates the final Tag 6304 CRC-16/CCITT-FALSE checksum.
 */
export function buildDynamicQrisPayload(params: {
  staticPayload?: string;
  merchantName: string;
  nmid?: string;
  amountIdr: number;
  feeType?: 'none' | 'fixed_idr' | 'percent';
  feeValue?: number;
}): {
  payload: string;
  crc16: string;
  amountInjected: number;
  feeInjected: number;
  isValidEmv: boolean;
} {
  const amount = Math.max(0, Math.round(Number(params.amountIdr) || 0));
  const feeVal = Math.max(0, Number(params.feeValue) || 0);
  const baseStatic =
    params.staticPayload && params.staticPayload.trim().startsWith('000201')
      ? params.staticPayload.trim()
      : buildStandardStaticQrisPayload(
          params.merchantName,
          params.nmid || 'ID1026008899123'
        );

  // Strip trailing 6304XXXX CRC if present
  const crcIdx = baseStatic.lastIndexOf('6304');
  let working =
    crcIdx !== -1 && crcIdx >= baseStatic.length - 10
      ? baseStatic.slice(0, crcIdx)
      : baseStatic;

  // Upgrade Point of Initiation Method from Static (010211) to Dynamic (010212)
  working = working.replace('010211', '010212');

  // Remove any pre-existing Tag 54 (amount) before Tag 5802ID
  const countryIdx = working.indexOf('5802ID');
  const amountStr = String(amount);
  const tag54 = amount > 0 ? formatEmvTag('54', amountStr) : '';

  let tag55And5657 = '';
  let feeInjected = 0;
  if (params.feeType === 'fixed_idr' && feeVal > 0) {
    feeInjected = Math.round(feeVal);
    tag55And5657 = '550202' + formatEmvTag('56', String(feeInjected));
  } else if (params.feeType === 'percent' && feeVal > 0 && feeVal <= 100) {
    feeInjected = Math.round((amount * feeVal) / 100);
    tag55And5657 = '550203' + formatEmvTag('57', String(feeVal));
  }

  let rebuiltWithoutCrc: string;
  if (countryIdx !== -1) {
    const beforeCountry = working
      .slice(0, countryIdx)
      .replace(/54\d{2}\d+/g, '');
    const fromCountry = working.slice(countryIdx);
    rebuiltWithoutCrc = `${beforeCountry}${tag54}${tag55And5657}${fromCountry}6304`;
  } else {
    rebuiltWithoutCrc = `${working}${tag54}${tag55And5657}5802ID6304`;
  }

  const crc16 = computeCrc16Ccitt(rebuiltWithoutCrc);
  const fullPayload = `${rebuiltWithoutCrc}${crc16}`;
  return {
    payload: fullPayload,
    crc16,
    amountInjected: amount,
    feeInjected,
    isValidEmv: verifyQrisCrc16(fullPayload),
  };
}

// ============================================================================
// 2. DOWN PAYMENT (DP % / FIXED IDR) & MULTI-GATEWAY WHATSAPP (From LensaStudio)
// ============================================================================

export function calculateCheckoutDownPayment(params: {
  totalIdr: number;
  downPaymentConfig?: MerchantDownPaymentConfig;
  selectedPayScheme: 'full' | 'dp';
}): {
  payableNowIdr: number;
  remainingBalanceIdr: number;
  isDpApplied: boolean;
  dpLabel: string;
} {
  const total = Math.max(0, Math.round(Number(params.totalIdr) || 0));
  const cfg = params.downPaymentConfig;
  if (
    !cfg ||
    !cfg.enabled ||
    params.selectedPayScheme !== 'dp' ||
    total <= 0 ||
    total < (cfg.minOrderIdr || 0)
  ) {
    return {
      payableNowIdr: total,
      remainingBalanceIdr: 0,
      isDpApplied: false,
      dpLabel: 'Pembayaran Lunas (100%)',
    };
  }

  let dpAmount = 0;
  if (cfg.mode === 'fixed_idr') {
    dpAmount = Math.min(total, Math.max(1000, Math.round(cfg.fixedAmountIdr || 0)));
  } else {
    const pct = Math.min(95, Math.max(5, Math.round(cfg.percentage || 50)));
    dpAmount = Math.round((total * pct) / 100);
  }

  if (dpAmount >= total || dpAmount <= 0) {
    return {
      payableNowIdr: total,
      remainingBalanceIdr: 0,
      isDpApplied: false,
      dpLabel: 'Pembayaran Lunas (100%)',
    };
  }

  return {
    payableNowIdr: dpAmount,
    remainingBalanceIdr: total - dpAmount,
    isDpApplied: true,
    dpLabel:
      cfg.label?.trim() ||
      (cfg.mode === 'percentage'
        ? `DP ${cfg.percentage}% (Uang Muka)`
        : `DP Tetap Rp ${dpAmount.toLocaleString('id-ID')}`),
  };
}

export const WHATSAPP_GATEWAY_PRESETS: Array<{
  id: WhatsappGatewayProvider;
  label: string;
  defaultEndpoint: string;
  description: string;
}> = [
  {
    id: 'direct_wa_me',
    label: 'Direct WhatsApp Link (wa.me)',
    defaultEndpoint: 'https://wa.me/',
    description: 'Mengarahkan pembeli langsung ke aplikasi WhatsApp tanpa token API pihak ketiga.',
  },
  {
    id: 'fonnte',
    label: 'Fonnte WhatsApp Gateway API',
    defaultEndpoint: 'https://api.fonnte.com/send',
    description: 'Kirim notifikasi & pengingat invoice otomatis melalui endpoint REST Fonnte.',
  },
  {
    id: 'wablas',
    label: 'Wablas WhatsApp Gateway API',
    defaultEndpoint: 'https://pati.wablas.com/api/send-message',
    description: 'Integrasi multi-device Wablas untuk notifikasi pesanan & pengingat DP.',
  },
  {
    id: 'wa_cloud_api',
    label: 'Meta WhatsApp Cloud API (Official)',
    defaultEndpoint: 'https://graph.facebook.com/v20.0/PHONE_NUMBER_ID/messages',
    description: 'Endpoint resmi Meta Cloud API untuk pengiriman template pesan bisnis.',
  },
];

export function buildWhatsappReminderMessage(params: {
  siteName: string;
  siteHostname: string;
  invoiceNumber: string;
  buyerName: string;
  buyerPhone: string;
  payableNowIdr: number;
  remainingBalanceIdr?: number;
  gatewayConfig?: MerchantWhatsappGatewayConfig;
}): {
  url: string;
  messageText: string;
  provider: WhatsappGatewayProvider;
  gatewayPayload: Record<string, unknown>;
} {
  const phone = sanitizeWhatsappNumber(params.buyerPhone) || '6281200000000';
  const provider = params.gatewayConfig?.provider || 'direct_wa_me';
  const rawTpl =
    params.gatewayConfig?.reminderTemplate?.trim() ||
    'Halo {name}, ini pengingat ramah untuk Invoice *{invoice}* di *{store}* ({host}). Tagihan saat ini: *Rp {amount}*. Silakan selesaikan pembayaran atau kirim bukti bayar Anda. Terima kasih!';

  const remainingNote =
    (params.remainingBalanceIdr || 0) > 0
      ? ` (Sisa pelunasan: Rp ${(params.remainingBalanceIdr || 0).toLocaleString('id-ID')})`
      : '';

  const messageText =
    rawTpl
      .replace(/\{name\}/g, params.buyerName || 'Pelanggan')
      .replace(/\{invoice\}/g, params.invoiceNumber)
      .replace(/\{store\}/g, params.siteName)
      .replace(/\{host\}/g, params.siteHostname)
      .replace(/\{amount\}/g, params.payableNowIdr.toLocaleString('id-ID')) +
    remainingNote;

  const url = `https://wa.me/${phone}?text=${encodeURIComponent(messageText)}`;

  let gatewayPayload: Record<string, unknown>;
  if (provider === 'fonnte') {
    gatewayPayload = {
      target: phone,
      message: messageText,
      countryCode: '62',
    };
  } else if (provider === 'wablas') {
    gatewayPayload = {
      phone,
      message: messageText,
      isGroup: false,
    };
  } else if (provider === 'wa_cloud_api') {
    gatewayPayload = {
      messaging_product: 'whatsapp',
      to: phone,
      type: 'text',
      text: { body: messageText },
    };
  } else {
    gatewayPayload = {
      mode: 'direct_wa_me',
      targetUrl: url,
      recipient: phone,
      message: messageText,
    };
  }

  return {
    url,
    messageText,
    provider,
    gatewayPayload,
  };
}

export function computeMerchantFinancialSummary(site: SiteProject): {
  activeProductsCount: number;
  activeCatalogValueIdr: number;
  averagePriceIdr: number;
  estimatedMonthlyGmvIdr: number;
  estimatedDpPortionIdr: number;
  estimatedPaidPortionIdr: number;
  dynamicQrisActive: boolean;
  dpEnabled: boolean;
} {
  const activeProducts = site.products.filter((p) => p.status !== 'archived');
  const activeProductsCount = activeProducts.length;
  const activeCatalogValueIdr = activeProducts.reduce(
    (sum, p) => sum + Math.max(0, p.priceIdr) * Math.max(1, Math.min(20, p.stock || 1)),
    0
  );
  const averagePriceIdr =
    activeProductsCount > 0
      ? Math.round(
          activeProducts.reduce((sum, p) => sum + Math.max(0, p.priceIdr), 0) /
            activeProductsCount
        )
      : 75000;

  const estimatedOrders = Math.max(4, Math.round((site.monthlyViews || 120) * 0.05));
  const estimatedMonthlyGmvIdr = averagePriceIdr * estimatedOrders;
  const dpCfg = site.paymentConfig?.downPayment;
  const dpEnabled = Boolean(dpCfg?.enabled);
  const dpRatio = dpEnabled
    ? Math.min(0.9, Math.max(0.1, (dpCfg?.percentage || 50) / 100))
    : 0;

  const estimatedDpPortionIdr = dpEnabled
    ? Math.round(estimatedMonthlyGmvIdr * 0.4 * dpRatio)
    : 0;
  const estimatedPaidPortionIdr = estimatedMonthlyGmvIdr - estimatedDpPortionIdr;

  return {
    activeProductsCount,
    activeCatalogValueIdr,
    averagePriceIdr,
    estimatedMonthlyGmvIdr,
    estimatedDpPortionIdr,
    estimatedPaidPortionIdr,
    dynamicQrisActive: Boolean(site.paymentConfig?.dynamicQris?.enabled),
    dpEnabled,
  };
}

// ============================================================================
// 3. INKFRAME FLIPBOOK AUDIO SYNTHESIZER & QUIZ GRADING ENGINE
// ============================================================================

/**
 * Synthesizes subtle, non-intrusive page-flip sound effects using the browser's
 * native Web Audio API so zero external MP3 files are required.
 */
export function playFlipbookPageSound(effect: FlipbookSoundEffect = 'paper-crisp'): void {
  if (effect === 'silent' || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    if (effect === 'paper-crisp') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.065);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    } else if (effect === 'wood-tap') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.055);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    } else {
      // chime-soft
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.11);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    }

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 180);
  } catch {
    // Ignore audio context autoplay restrictions
  }
}

export function gradeInteractiveQuiz(
  items: SiteBlockItem[],
  selectedAnswers: Record<string, number>
): {
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  scorePercent: number;
  passed: boolean;
} {
  const totalQuestions = items.length;
  if (totalQuestions === 0) {
    return {
      totalQuestions: 0,
      answeredCount: 0,
      correctCount: 0,
      scorePercent: 0,
      passed: false,
    };
  }
  let answeredCount = 0;
  let correctCount = 0;
  for (const item of items) {
    const picked = selectedAnswers[item.id];
    if (typeof picked === 'number') {
      answeredCount += 1;
      const expected = typeof item.correctIndex === 'number' ? item.correctIndex : 0;
      if (picked === expected) {
        correctCount += 1;
      }
    }
  }
  const scorePercent = Math.round((correctCount / totalQuestions) * 100);
  return {
    totalQuestions,
    answeredCount,
    correctCount,
    scorePercent,
    passed: scorePercent >= 70,
  };
}

// ============================================================================
// 4. CONTENT IMPORTERS: WORDPRESS XML (WXR)/JSON & MD/HTML/TXT (WiyataxLMS + InkFrame)
// ============================================================================

export function stripUnsafeHtmlToCleanMarkdown(rawHtml: string): string {
  if (!rawHtml || typeof rawHtml !== 'string') return '';
  return rawHtml
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(['"])[\s\S]*?\1/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, '\n# $1\n')
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, '\n## $1\n')
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, '\n### $1\n')
    .replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**')
    .replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, '*$2*')
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '- $1\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractXmlTagText(xmlChunk: string, tagName: string): string {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`<${escaped}[^>]*>([\\s\\S]*?)<\\/${escaped}>`, 'i');
  const match = xmlChunk.match(regex);
  if (!match) return '';
  return match[1]
    .replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/i, '$1')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1')
    .trim();
}

export function parseWordPressImport(params: {
  rawContent: string;
  existingPosts: BlogPost[];
  authorName?: string;
  nowIso?: string;
}): {
  posts: BlogPost[];
  importedCount: number;
  skippedCount: number;
  formatDetected: 'wxr_xml' | 'json' | 'invalid';
  summary: string;
} {
  const raw = (params.rawContent || '').trim();
  const nowIso = params.nowIso || new Date().toISOString();
  const defaultAuthor = params.authorName || 'Editor Situs';
  const workingPosts: BlogPost[] = [...params.existingPosts];
  const createdPosts: BlogPost[] = [];
  let skippedCount = 0;

  if (!raw) {
    return {
      posts: [],
      importedCount: 0,
      skippedCount: 0,
      formatDetected: 'invalid',
      summary: 'Konten impor kosong.',
    };
  }

  // Case 1: JSON Array or Object with posts/items
  if (raw.startsWith('[') || raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw);
      const list: Array<Record<string, unknown>> = Array.isArray(parsed)
        ? parsed
        : Array.isArray((parsed as { posts?: unknown[] }).posts)
          ? ((parsed as { posts: Array<Record<string, unknown>> }).posts)
          : Array.isArray((parsed as { items?: unknown[] }).items)
            ? ((parsed as { items: Array<Record<string, unknown>> }).items)
            : [];

      list.slice(0, 50).forEach((item, idx) => {
        const rawTitle =
          typeof item.title === 'string'
            ? item.title
            : typeof (item.title as { rendered?: string })?.rendered === 'string'
              ? (item.title as { rendered: string }).rendered
              : '';
        const rawBody =
          typeof item.content === 'string'
            ? item.content
            : typeof (item.content as { rendered?: string })?.rendered === 'string'
              ? (item.content as { rendered: string }).rendered
              : typeof item.body === 'string'
                ? item.body
                : '';

        const cleanTitle = stripUnsafeHtmlToCleanMarkdown(rawTitle).slice(0, 140);
        const cleanContent = stripUnsafeHtmlToCleanMarkdown(rawBody);
        if (!cleanTitle || !cleanContent) {
          skippedCount += 1;
          return;
        }

        const rawExcerpt =
          typeof item.excerpt === 'string'
            ? item.excerpt
            : typeof (item.excerpt as { rendered?: string })?.rendered === 'string'
              ? (item.excerpt as { rendered: string }).rendered
              : cleanContent.slice(0, 160);

        const baseSlug = sanitizeSlug(
          typeof item.slug === 'string' && item.slug.trim() ? item.slug : cleanTitle
        );
        const uniqueSlug = ensureUniquePostSlug(baseSlug, workingPosts);
        const tags = Array.isArray(item.tags)
          ? item.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 6)
          : ['wordpress-import'];

        const newPost: BlogPost = {
          id: `post_wp_${idx + 1}_${uniqueSlug.slice(0, 12)}`,
          slug: uniqueSlug,
          title: cleanTitle,
          excerpt: stripUnsafeHtmlToCleanMarkdown(rawExcerpt).slice(0, 180) || cleanTitle,
          content: cleanContent,
          authorName:
            typeof item.authorName === 'string' && item.authorName.trim()
              ? item.authorName.trim()
              : defaultAuthor,
          tags: tags.length > 0 ? tags : ['artikel'],
          status: item.status === 'draft' ? 'draft' : 'published',
          publishedAt: nowIso,
          scheduledAt: null,
          source: 'manual',
          updatedAt: nowIso,
        };
        workingPosts.push(newPost);
        createdPosts.push(newPost);
      });

      return {
        posts: createdPosts,
        importedCount: createdPosts.length,
        skippedCount,
        formatDetected: 'json',
        summary: `Berhasil mengimpor ${createdPosts.length} artikel dari JSON (${skippedCount} dilewati).`,
      };
    } catch {
      return {
        posts: [],
        importedCount: 0,
        skippedCount: 0,
        formatDetected: 'invalid',
        summary: 'Format JSON tidak valid.',
      };
    }
  }

  // Case 2: WordPress WXR XML (<item>...</item>)
  if (raw.includes('<item') && raw.includes('</item>')) {
    const itemMatches = raw.match(/<item[\s\S]*?<\/item>/gi) || [];
    itemMatches.slice(0, 50).forEach((chunk, idx) => {
      const postType = extractXmlTagText(chunk, 'wp:post_type');
      if (postType && postType !== 'post' && postType !== 'page' && postType !== 'article') {
        skippedCount += 1;
        return;
      }
      const rawTitle = extractXmlTagText(chunk, 'title');
      const rawContent =
        extractXmlTagText(chunk, 'content:encoded') ||
        extractXmlTagText(chunk, 'description');
      const rawExcerpt = extractXmlTagText(chunk, 'excerpt:encoded');
      const wpSlug = extractXmlTagText(chunk, 'wp:post_name');
      const wpStatus = extractXmlTagText(chunk, 'wp:status');
      const creator = extractXmlTagText(chunk, 'dc:creator') || defaultAuthor;

      const cleanTitle = stripUnsafeHtmlToCleanMarkdown(rawTitle).slice(0, 140);
      const cleanContent = stripUnsafeHtmlToCleanMarkdown(rawContent);
      if (!cleanTitle || !cleanContent) {
        skippedCount += 1;
        return;
      }

      const categoryMatches = chunk.match(/<category[^>]*>([\s\S]*?)<\/category>/gi) || [];
      const tags = categoryMatches
        .map((c) =>
          c
            .replace(/<\/?category[^>]*>/gi, '')
            .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1')
            .trim()
        )
        .filter(Boolean)
        .slice(0, 5);

      const baseSlug = sanitizeSlug(wpSlug || cleanTitle);
      const uniqueSlug = ensureUniquePostSlug(baseSlug, workingPosts);
      const cleanExcerpt =
        stripUnsafeHtmlToCleanMarkdown(rawExcerpt).slice(0, 180) ||
        cleanContent.slice(0, 160);

      const newPost: BlogPost = {
        id: `post_wxr_${idx + 1}_${uniqueSlug.slice(0, 12)}`,
        slug: uniqueSlug,
        title: cleanTitle,
        excerpt: cleanExcerpt,
        content: cleanContent,
        authorName: creator,
        tags: tags.length > 0 ? tags : ['wxr-import'],
        status: wpStatus === 'draft' ? 'draft' : 'published',
        publishedAt: nowIso,
        scheduledAt: null,
        source: 'manual',
        updatedAt: nowIso,
      };
      workingPosts.push(newPost);
      createdPosts.push(newPost);
    });

    return {
      posts: createdPosts,
      importedCount: createdPosts.length,
      skippedCount,
      formatDetected: 'wxr_xml',
      summary: `Berhasil mengimpor ${createdPosts.length} artikel dari WordPress XML WXR (${skippedCount} item dilewati).`,
    };
  }

  return {
    posts: [],
    importedCount: 0,
    skippedCount: 0,
    formatDetected: 'invalid',
    summary: 'Format tidak dikenali. Gunakan XML WXR WordPress (<item>) atau JSON array artikel.',
  };
}

export function parseMultiDocumentImport(params: {
  filename: string;
  rawContent: string;
  targetMode: 'blog_post' | 'richtext_block';
  existingPosts: BlogPost[];
  authorName?: string;
  nowIso?: string;
}): {
  post?: BlogPost;
  block?: SiteBlock;
  detectedExt: 'md' | 'html' | 'txt';
  summary: string;
} {
  const lowerName = (params.filename || 'dokumen.md').toLowerCase();
  const detectedExt: 'md' | 'html' | 'txt' = lowerName.endsWith('.html') || lowerName.endsWith('.htm')
    ? 'html'
    : lowerName.endsWith('.txt')
      ? 'txt'
      : 'md';

  const nowIso = params.nowIso || new Date().toISOString();
  const cleanBody =
    detectedExt === 'html'
      ? stripUnsafeHtmlToCleanMarkdown(params.rawContent)
      : stripUnsafeHtmlToCleanMarkdown(params.rawContent);

  const headingMatch = cleanBody.match(/^#\s+(.+)$/m);
  const baseTitle =
    headingMatch?.[1]?.trim() ||
    params.filename.replace(/\.(md|markdown|html|htm|txt)$/i, '').replace(/[\-_]+/g, ' ').trim() ||
    'Dokumen Impor Baru';

  if (params.targetMode === 'richtext_block') {
    const block: SiteBlock = {
      id: `blk_doc_${sanitizeSlug(baseTitle).slice(0, 12)}`,
      type: 'richtext',
      visible: true,
      eyebrow: `DOKUMEN ${detectedExt.toUpperCase()}`,
      heading: baseTitle.slice(0, 120),
      subheading: `Diimpor dari berkas ${params.filename}`,
      body: cleanBody || 'Konten dokumen kosong.',
    };
    return {
      block,
      detectedExt,
      summary: `Berkas ${params.filename} berhasil dikonversi menjadi Blok Rich Text / Markdown.`,
    };
  }

  const uniqueSlug = ensureUniquePostSlug(sanitizeSlug(baseTitle), params.existingPosts);
  const post: BlogPost = {
    id: `post_doc_${uniqueSlug.slice(0, 14)}`,
    slug: uniqueSlug,
    title: baseTitle.slice(0, 140),
    excerpt: cleanBody.replace(/^#+\s+/gm, '').slice(0, 165) || baseTitle,
    content: cleanBody || baseTitle,
    authorName: params.authorName || 'Penulis Situs',
    tags: [detectedExt, 'dokumen'],
    status: 'published',
    publishedAt: nowIso,
    scheduledAt: null,
    source: 'manual',
    updatedAt: nowIso,
  };

  return {
    post,
    detectedExt,
    summary: `Berkas ${params.filename} berhasil diimpor menjadi artikel "${post.title}".`,
  };
}

// ============================================================================
// 5. 5-MODE BACKUP & RESTORE ENGINE WITH SHA-256 INTEGRITY + THEME SKIN EXPORT
// ============================================================================

export const BACKUP_MODE_META: Array<{
  mode: SiteBackupMode;
  labelId: string;
  labelEn: string;
  descId: string;
}> = [
  {
    mode: 'full',
    labelId: '1. Full Site Backup (Lengkap)',
    labelEn: '1. Full Site Backup',
    descId: 'Mencakup seluruh blok halaman, artikel blog, katalog produk, tema, SEO, pembayaran, dan modul add-on situs.',
  },
  {
    mode: 'partial',
    labelId: '2. Partial Backup (Struktur & Blok Halaman)',
    labelEn: '2. Partial Backup (Blocks & Layout)',
    descId: 'Hanya mencadangkan susunan blok kanvas visual beserta pengaturan tata letak template.',
  },
  {
    mode: 'incremental',
    labelId: '3. Incremental Backup (Perubahan Terbaru)',
    labelEn: '3. Incremental Backup (Delta Changes)',
    descId: 'Mencadangkan artikel, produk, dan konfigurasi yang berubah sejak pencadangan terakhir.',
  },
  {
    mode: 'text_code',
    labelId: '4. Text, Artikel & Code Studio',
    labelEn: '4. Text, Posts & Code Studio',
    descId: 'Mencadangkan seluruh teks artikel Go-Blog, metadata SEO, dan kode HTML/CSS/JS kustom.',
  },
  {
    mode: 'media',
    labelId: '5. Media, Katalog & Multi-CDN Manifest',
    labelEn: '5. Media, Catalog & Multi-CDN Manifest',
    descId: 'Mencadangkan daftar produk katalog beserta manifes URL media R2 / Multi-CDN situs.',
  },
];

/**
 * Deterministic, pure TypeScript SHA-256 implementation (FIPS 180-4)
 * so backup bundle creation & verification run synchronously in both Node tests and browser.
 */
export function computeSha256HexSync(asciiInput: string): string {
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];

  const utf8 = new TextEncoder().encode(asciiInput);
  const bitLen = utf8.length * 8;
  const totalBytes = Math.ceil((utf8.length + 9) / 64) * 64;
  const padded = new Uint8Array(totalBytes);
  padded.set(utf8);
  padded[utf8.length] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(totalBytes - 4, bitLen >>> 0, false);
  view.setUint32(totalBytes - 8, Math.floor(bitLen / 0x100000000), false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  const rotr = (n: number, x: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < totalBytes; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(7, w[i - 15]) ^ rotr(18, w[i - 15]) ^ (w[i - 15] >>> 3);
      const s1 = rotr(17, w[i - 2]) ^ rotr(19, w[i - 2]) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((v) => v.toString(16).padStart(8, '0'))
    .join('');
}

export interface SiteBackupBundle {
  format: 'vzbuilder_site_archive_v1';
  mode: SiteBackupMode;
  siteId: string;
  siteHostname: string;
  siteName: string;
  createdAt: string;
  sha256: string;
  data: Partial<SiteProject>;
}

export function createSiteBackupBundle(
  site: SiteProject,
  mode: SiteBackupMode = 'full',
  nowIso: string = new Date().toISOString()
): SiteBackupBundle {
  let data: Partial<SiteProject>;

  if (mode === 'partial') {
    data = {
      blocks: site.blocks,
      builderSettings: site.builderSettings,
      businessSettings: site.businessSettings,
      blogSettings: site.blogSettings,
    };
  } else if (mode === 'incremental') {
    const cutoff = site.addonsConfig?.lastBackupMeta?.lastBackupAt || '';
    const recentPosts = cutoff
      ? site.posts.filter((p) => (p.updatedAt || '') >= cutoff)
      : site.posts;
    data = {
      blocks: site.blocks,
      posts: recentPosts,
      products: site.products,
      theme: site.theme,
      updatedAt: nowIso,
    };
  } else if (mode === 'text_code') {
    data = {
      seoTitle: site.seoTitle,
      seoDescription: site.seoDescription,
      seoConfig: site.seoConfig,
      posts: site.posts,
      customCode: site.customCode,
    };
  } else if (mode === 'media') {
    data = {
      products: site.products,
      addonsConfig: site.addonsConfig,
      advancedDesign: site.advancedDesign,
    };
  } else {
    // full
    data = {
      name: site.name,
      seoTitle: site.seoTitle,
      seoDescription: site.seoDescription,
      seoConfig: site.seoConfig,
      theme: site.theme,
      advancedDesign: site.advancedDesign,
      builderSettings: site.builderSettings,
      businessSettings: site.businessSettings,
      blogSettings: site.blogSettings,
      paymentConfig: site.paymentConfig,
      addonsConfig: site.addonsConfig,
      customCode: site.customCode,
      blocks: site.blocks,
      posts: site.posts,
      products: site.products,
    };
  }

  const canonicalDataStr = JSON.stringify(data);
  const sha256 = computeSha256HexSync(canonicalDataStr);

  return {
    format: 'vzbuilder_site_archive_v1',
    mode,
    siteId: site.id,
    siteHostname: site.hostname,
    siteName: site.name,
    createdAt: nowIso,
    sha256,
    data,
  };
}

export function verifyAndRestoreSiteBackup(
  currentSite: SiteProject,
  rawBundleJson: string
): {
  ok: boolean;
  restoredSite?: SiteProject;
  mode?: SiteBackupMode;
  verifiedSha256?: string;
  error?: string;
} {
  try {
    const parsed = JSON.parse(rawBundleJson) as Partial<SiteBackupBundle>;
    if (
      !parsed ||
      parsed.format !== 'vzbuilder_site_archive_v1' ||
      !parsed.data ||
      typeof parsed.data !== 'object'
    ) {
      return {
        ok: false,
        error: 'Format arsip bukan bundel cadangan VZ Builder yang valid.',
      };
    }

    const computedHash = computeSha256HexSync(JSON.stringify(parsed.data));
    if (parsed.sha256 && parsed.sha256 !== computedHash) {
      return {
        ok: false,
        error: `Verifikasi integritas SHA-256 gagal! Hash bundel (${parsed.sha256.slice(0, 10)}...) tidak cocok dengan isi data (${computedHash.slice(0, 10)}...).`,
      };
    }

    const d = parsed.data;
    const restoredSite: SiteProject = {
      ...currentSite,
      name: typeof d.name === 'string' && d.name.trim() ? d.name.trim() : currentSite.name,
      seoTitle: typeof d.seoTitle === 'string' ? d.seoTitle : currentSite.seoTitle,
      seoDescription:
        typeof d.seoDescription === 'string' ? d.seoDescription : currentSite.seoDescription,
      seoConfig: d.seoConfig ? { ...currentSite.seoConfig, ...d.seoConfig } : currentSite.seoConfig,
      theme: d.theme ? { ...currentSite.theme, ...d.theme } : currentSite.theme,
      advancedDesign: d.advancedDesign
        ? { ...currentSite.advancedDesign, ...d.advancedDesign }
        : currentSite.advancedDesign,
      builderSettings: d.builderSettings ?? currentSite.builderSettings,
      businessSettings: d.businessSettings ?? currentSite.businessSettings,
      blogSettings: d.blogSettings ?? currentSite.blogSettings,
      paymentConfig: d.paymentConfig ?? currentSite.paymentConfig,
      addonsConfig: d.addonsConfig ?? currentSite.addonsConfig,
      customCode: d.customCode ?? currentSite.customCode,
      blocks: Array.isArray(d.blocks) ? d.blocks : currentSite.blocks,
      posts: Array.isArray(d.posts) ? d.posts : currentSite.posts,
      products: Array.isArray(d.products) ? d.products : currentSite.products,
      updatedAt: new Date().toISOString(),
    };

    return {
      ok: true,
      restoredSite,
      mode: parsed.mode || 'full',
      verifiedSha256: computedHash,
    };
  } catch {
    return {
      ok: false,
      error: 'Gagal membaca berkas cadangan. Pastikan format JSON/.vzbk utuh.',
    };
  }
}

export function exportSiteThemeSkin(
  site: SiteProject,
  format: 'json' | 'xml' = 'json'
): string {
  if (format === 'xml') {
    const t = site.theme;
    const a = site.advancedDesign;
    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      `<vzThemeSkin site="${site.hostname}" version="1.0">`,
      `  <accentHex>${t.accentHex}</accentHex>`,
      `  <surfaceMode>${t.surfaceMode}</surfaceMode>`,
      `  <fontStyle>${t.fontStyle}</fontStyle>`,
      `  <borderRadius>${t.borderRadius}</borderRadius>`,
      `  <fontScale>${a?.fontScale || 'normal'}</fontScale>`,
      `  <sectionSpacing>${a?.sectionSpacing || 'comfortable'}</sectionSpacing>`,
      `  <customBgHex>${a?.customBgHex || ''}</customBgHex>`,
      `  <customSurfaceHex>${a?.customSurfaceHex || ''}</customSurfaceHex>`,
      `  <customTextHex>${a?.customTextHex || ''}</customTextHex>`,
      '</vzThemeSkin>',
    ].join('\n');
  }

  return JSON.stringify(
    {
      format: 'vz_theme_skin_v1',
      siteHostname: site.hostname,
      theme: site.theme,
      advancedDesign: site.advancedDesign,
    },
    null,
    2
  );
}

export function importSiteThemeSkin(
  site: SiteProject,
  rawSkin: string
): {
  ok: boolean;
  theme?: SiteThemeConfig;
  advancedDesign?: AdvancedDesignConfig;
  error?: string;
} {
  const trimmed = (rawSkin || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'Konten skin tema kosong.' };
  }

  if (trimmed.startsWith('<')) {
    const accentHex = extractXmlTagText(trimmed, 'accentHex') || site.theme.accentHex;
    const surfaceMode =
      extractXmlTagText(trimmed, 'surfaceMode') === 'dark' ? 'dark' : 'light';
    const fontRaw = extractXmlTagText(trimmed, 'fontStyle');
    const fontStyle: SiteThemeConfig['fontStyle'] =
      fontRaw === 'editorial' || fontRaw === 'mono' ? fontRaw : 'modern';
    const radiusRaw = extractXmlTagText(trimmed, 'borderRadius');
    const borderRadius: SiteThemeConfig['borderRadius'] =
      radiusRaw === 'sharp' || radiusRaw === 'soft' ? radiusRaw : 'medium';

    return {
      ok: true,
      theme: {
        accentHex: /^#[0-9A-Fa-f]{6}$/.test(accentHex) ? accentHex : site.theme.accentHex,
        surfaceMode,
        fontStyle,
        borderRadius,
      },
    };
  }

  try {
    const parsed = JSON.parse(trimmed) as {
      theme?: Partial<SiteThemeConfig>;
      advancedDesign?: Partial<AdvancedDesignConfig>;
    };
    if (!parsed || typeof parsed !== 'object' || !parsed.theme) {
      return { ok: false, error: 'Struktur JSON skin tema tidak ditemukan.' };
    }
    const t = parsed.theme;
    const nextTheme: SiteThemeConfig = {
      accentHex:
        typeof t.accentHex === 'string' && /^#[0-9A-Fa-f]{6}$/.test(t.accentHex)
          ? t.accentHex
          : site.theme.accentHex,
      surfaceMode: t.surfaceMode === 'dark' ? 'dark' : 'light',
      fontStyle:
        t.fontStyle === 'editorial' || t.fontStyle === 'mono' ? t.fontStyle : 'modern',
      borderRadius:
        t.borderRadius === 'sharp' || t.borderRadius === 'soft'
          ? t.borderRadius
          : 'medium',
    };
    return {
      ok: true,
      theme: nextTheme,
      advancedDesign: parsed.advancedDesign
        ? ({ ...site.advancedDesign, ...parsed.advancedDesign } as AdvancedDesignConfig)
        : site.advancedDesign,
    };
  } catch {
    return { ok: false, error: 'Gagal memproses berkas skin tema (JSON/XML tidak valid).' };
  }
}

// ============================================================================
// 6. PER-SITE OPT-IN ADD-ONS CONFIG, TICKETS (TKT-...) & OPEN REST API v1
// ============================================================================

export function generateSupportTicketNumber(
  hostname = 'situs.kaca.blog',
  now: Date = new Date()
): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hostCode =
    hostname
      .split('.')[0]
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 4) || 'SITE';
  const seq = Math.floor(1000 + Math.random() * 9000);
  return `TKT-${y}${m}${d}-${hostCode}-${seq}`;
}

export function generateSiteRestApiKey(siteId: string, hostname: string): string {
  const hash = computeSha256HexSync(`${siteId}:${hostname}:vzk_v1`).slice(0, 18);
  return `vzk_live_${hash}`;
}

export function getDefaultSiteAddonsConfig(site?: Partial<SiteProject>): SiteAddonsConfig {
  const siteId = site?.id || 'site_default';
  const hostname = site?.hostname || 'situs.kaca.blog';
  const siteName = site?.name || 'Situs VZ';

  return {
    readerReviews: {
      enabled: false, // Opt-in per site!
      allowReplies: true,
      heading: `Ulasan & Komentar Pengunjung ${siteName}`,
      entries: [
        {
          id: 'rev_seed_1',
          authorName: 'Nadia Pramesti',
          rating: 5,
          comment: `Tampilan ${siteName} sangat rapi, responsif di HP, dan informasinya lengkap.`,
          createdAt: '2026-11-28T09:00:00.000Z',
          replies: [
            {
              id: 'rep_seed_1',
              authorName: `Admin ${siteName}`,
              isOwner: true,
              comment: 'Terima kasih banyak atas ulasan positifnya!',
              createdAt: '2026-11-28T10:15:00.000Z',
            },
          ],
        },
      ],
    },
    supportTickets: {
      enabled: false, // Opt-in per site!
      departmentLabel: `Layanan Bantuan & Pertanyaan ${siteName}`,
      slaNote: 'Tim kami membalas tiket bantuan dalam 1×24 jam kerja.',
      tickets: [
        {
          ticketId: `TKT-20261129-${hostname.split('.')[0].toUpperCase().slice(0, 4) || 'SITE'}-1042`,
          visitorName: 'Rizky Pratama',
          visitorContact: '081299887766',
          category: 'general',
          subject: 'Pertanyaan Jadwal & Ketersediaan Layanan',
          message: `Halo Admin ${siteName}, apakah layanan akhir pekan ini masih tersedia?`,
          status: 'answered',
          ownerReply: 'Halo Kak Rizky, untuk akhir pekan ini slot pagi & sore masih tersedia. Silakan lanjut booking.',
          createdAt: '2026-11-29T04:00:00.000Z',
          updatedAt: '2026-11-29T05:00:00.000Z',
        },
      ],
    },
    restApi: {
      enabled: false, // Opt-in per site!
      apiKey: generateSiteRestApiKey(siteId, hostname),
      allowPublicRead: true,
      allowedEndpoints: ['site_profile', 'posts', 'products', 'reviews', 'tickets'],
    },
    multiCdn: {
      preferredProvider: 'cloudflare_r2',
      r2PublicDomain: `https://cdn.vz.gay/${site?.slug || 'tenant'}`,
      s3EndpointUrl: '',
      cloudinaryCloudName: '',
      gdriveFolderId: '',
    },
    spellCheck: {
      enabled: true,
      lang: 'id',
      personalDictionary: ['vz', 'qris', 'jomokerto', 'ngawi', 'tripay', 'kaca', 'jajanan'],
      customDicName: '',
      customDicWords: [],
    },
    communityTimeline: {
      enabled: false, // Opt-in per site!
      heading: `Dinding Timeline Foto Komunitas ${siteName}`,
      allowVisitorUpload: true,
      posts: [
        {
          id: 'tl_seed_1',
          authorName: 'Bung Jomok Kartawijaya',
          authorHandle: '@presiden_jomok',
          roleBadge: 'FOUNDER',
          locationLabel: 'NGAWI',
          caption: `Suasana kopi pagi & diskusi komunitas di ${siteName}. Hanya menerima unggahan gambar ramah CDN.`,
          imageUrl: 'data:image/svg+xml;utf8,' + encodeURIComponent(
            `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360"><rect width="640" height="360" fill="#0F5E46"/><rect x="20" y="20" width="600" height="320" fill="none" stroke="#B8860B" stroke-width="3"/><text x="320" y="165" text-anchor="middle" fill="#F4F1EA" font-family="sans-serif" font-size="22" font-weight="bold">${siteName.replace(/[<>&"']/g, '')}</text><text x="320" y="205" text-anchor="middle" fill="#D1FAE5" font-family="monospace" font-size="14">TIMELINE GAMBAR KOMUNITAS · CDN-SAFE MIME</text></svg>`
          ),
          imageMimeType: 'image/svg+xml',
          likesCount: 18,
          createdAt: '2026-11-29T07:30:00.000Z',
        },
      ],
    },
    communityChat: {
      enabled: false, // Opt-in per site!
      heading: `Ruang Obrolan Multi-Kanal ${siteName}`,
      channels: ['#alun-alun-umum', '#tanya-layanan', '#mabar-komunitas'],
      messages: [
        {
          id: 'chat_seed_1',
          channel: '#alun-alun-umum',
          senderName: `Admin ${siteName}`,
          senderRole: 'owner',
          text: `Selamat datang di kanal diskusi publik ${siteName}! Silakan pilih kanal topik di atas.`,
          createdAt: '2026-11-29T08:00:00.000Z',
        },
        {
          id: 'chat_seed_2',
          channel: '#tanya-layanan',
          senderName: 'Raden Slamet',
          senderRole: 'member',
          text: 'Apakah pendaftaran kartu member komunitas dan katalog minggu ini sudah dibuka?',
          createdAt: '2026-11-29T08:15:00.000Z',
        },
      ],
    },
  };
}

export function normalizeSiteAddonsConfig(
  raw: Partial<SiteAddonsConfig> | undefined | null,
  site?: Partial<SiteProject>
): SiteAddonsConfig {
  const defaults = getDefaultSiteAddonsConfig(site);
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }

  const rawReviews = raw.readerReviews;
  const entries: SiteReaderReviewEntry[] = Array.isArray(rawReviews?.entries)
    ? rawReviews.entries.slice(0, 50).map((e, idx) => ({
        id: (e.id || `rev_${idx + 1}`).toString(),
        authorName: (e.authorName || 'Pengunjung').toString().trim().slice(0, 60),
        rating: Math.min(5, Math.max(1, Math.round(Number(e.rating) || 5))),
        comment: (e.comment || '').toString().trim().slice(0, 600),
        targetSlug: e.targetSlug ? String(e.targetSlug) : undefined,
        createdAt: e.createdAt || new Date().toISOString(),
        replies: Array.isArray(e.replies)
          ? e.replies.slice(0, 15).map((r, rIdx) => ({
              id: (r.id || `rep_${idx}_${rIdx}`).toString(),
              authorName: (r.authorName || 'Admin').toString().trim().slice(0, 60),
              isOwner: Boolean(r.isOwner),
              comment: (r.comment || '').toString().trim().slice(0, 400),
              createdAt: r.createdAt || new Date().toISOString(),
            }))
          : [],
      }))
    : defaults.readerReviews.entries;

  const rawTickets = raw.supportTickets;
  const tickets: SiteSupportTicketEntry[] = Array.isArray(rawTickets?.tickets)
    ? rawTickets.tickets.slice(0, 50).map((t, idx) => ({
        ticketId: (t.ticketId || `TKT-2026-${idx + 1000}`).toString().slice(0, 32),
        visitorName: (t.visitorName || 'Pengunjung').toString().trim().slice(0, 60),
        visitorContact: (t.visitorContact || '').toString().trim().slice(0, 80),
        category:
          t.category === 'order_payment' ||
          t.category === 'booking' ||
          t.category === 'technical'
            ? t.category
            : 'general',
        subject: (t.subject || 'Pertanyaan Pelanggan').toString().trim().slice(0, 120),
        message: (t.message || '').toString().trim().slice(0, 800),
        status:
          t.status === 'answered' || t.status === 'resolved' ? t.status : 'open',
        ownerReply: t.ownerReply ? String(t.ownerReply).trim().slice(0, 800) : undefined,
        createdAt: t.createdAt || new Date().toISOString(),
        updatedAt: t.updatedAt || new Date().toISOString(),
      }))
    : defaults.supportTickets.tickets;

  const rawApi = raw.restApi;
  const rawCdn = raw.multiCdn;
  const preferredCdn: MultiCdnProviderId =
    rawCdn?.preferredProvider === 's3_compatible' ||
    rawCdn?.preferredProvider === 'gdrive_cdn' ||
    rawCdn?.preferredProvider === 'cloudinary'
      ? rawCdn.preferredProvider
      : 'cloudflare_r2';

  const rawSpell = raw.spellCheck;
  const rawTimeline = raw.communityTimeline;
  const rawChat = raw.communityChat;

  return {
    readerReviews: {
      enabled: Boolean(rawReviews?.enabled ?? defaults.readerReviews.enabled),
      allowReplies: Boolean(rawReviews?.allowReplies ?? defaults.readerReviews.allowReplies),
      heading:
        (rawReviews?.heading || defaults.readerReviews.heading).toString().trim().slice(0, 100),
      entries,
    },
    supportTickets: {
      enabled: Boolean(rawTickets?.enabled ?? defaults.supportTickets.enabled),
      departmentLabel: (
        rawTickets?.departmentLabel || defaults.supportTickets.departmentLabel
      )
        .toString()
        .trim()
        .slice(0, 100),
      slaNote: (rawTickets?.slaNote || defaults.supportTickets.slaNote)
        .toString()
        .trim()
        .slice(0, 180),
      tickets,
    },
    restApi: {
      enabled: Boolean(rawApi?.enabled ?? defaults.restApi.enabled),
      apiKey: (rawApi?.apiKey || defaults.restApi.apiKey).toString().trim().slice(0, 64),
      allowPublicRead: Boolean(rawApi?.allowPublicRead ?? defaults.restApi.allowPublicRead),
      allowedEndpoints: Array.isArray(rawApi?.allowedEndpoints)
        ? (rawApi.allowedEndpoints as SiteRestApiEndpointKey[])
        : defaults.restApi.allowedEndpoints,
    },
    multiCdn: {
      preferredProvider: preferredCdn,
      r2PublicDomain: (rawCdn?.r2PublicDomain ?? defaults.multiCdn.r2PublicDomain)
        .toString()
        .trim()
        .slice(0, 160),
      s3EndpointUrl: (rawCdn?.s3EndpointUrl ?? '').toString().trim().slice(0, 160),
      cloudinaryCloudName: (rawCdn?.cloudinaryCloudName ?? '').toString().trim().slice(0, 80),
      gdriveFolderId: (rawCdn?.gdriveFolderId ?? '').toString().trim().slice(0, 80),
    },
    spellCheck: {
      enabled: Boolean(rawSpell?.enabled ?? defaults.spellCheck?.enabled ?? true),
      lang: rawSpell?.lang ?? defaults.spellCheck?.lang ?? 'id',
      personalDictionary: Array.isArray(rawSpell?.personalDictionary)
        ? rawSpell.personalDictionary
        : defaults.spellCheck?.personalDictionary ?? [],
      customDicName: rawSpell?.customDicName ?? '',
      customDicWords: Array.isArray(rawSpell?.customDicWords) ? rawSpell.customDicWords : [],
    },
    communityTimeline: {
      enabled: Boolean(rawTimeline?.enabled ?? defaults.communityTimeline?.enabled ?? false),
      heading:
        (rawTimeline?.heading || defaults.communityTimeline?.heading || 'Dinding Timeline Komunitas')
          .toString()
          .trim()
          .slice(0, 100),
      allowVisitorUpload: Boolean(
        rawTimeline?.allowVisitorUpload ?? defaults.communityTimeline?.allowVisitorUpload ?? true
      ),
      posts: Array.isArray(rawTimeline?.posts)
        ? rawTimeline.posts
        : defaults.communityTimeline?.posts ?? [],
    },
    communityChat: {
      enabled: Boolean(rawChat?.enabled ?? defaults.communityChat?.enabled ?? false),
      heading:
        (rawChat?.heading || defaults.communityChat?.heading || 'Ruang Obrolan Komunitas')
          .toString()
          .trim()
          .slice(0, 100),
      channels:
        Array.isArray(rawChat?.channels) && rawChat.channels.length > 0
          ? rawChat.channels
          : defaults.communityChat?.channels ?? ['#alun-alun-umum', '#diskusi'],
      messages: Array.isArray(rawChat?.messages)
        ? rawChat.messages
        : defaults.communityChat?.messages ?? [],
    },
    vzConverterWaitlistEnabled: Boolean(raw.vzConverterWaitlistEnabled ?? false),
    lastBackupMeta: raw.lastBackupMeta,
  };
}

export function buildSiteRestApiV1Response(
  site: SiteProject,
  endpoint: SiteRestApiEndpointKey = 'site_profile',
  providedApiKey?: string
): {
  status: number;
  ok: boolean;
  payload: Record<string, unknown>;
} {
  const addons = normalizeSiteAddonsConfig(site.addonsConfig, site);

  if (!addons.restApi.enabled) {
    return {
      status: 403,
      ok: false,
      payload: {
        error: 'REST_API_MODULE_DISABLED',
        message: `Modul Open REST API v1 belum diaktifkan oleh pemilik situs ${site.hostname}.`,
      },
    };
  }

  const keyValid =
    providedApiKey && providedApiKey.trim() === addons.restApi.apiKey;

  if (!addons.restApi.allowPublicRead && !keyValid) {
    return {
      status: 401,
      ok: false,
      payload: {
        error: 'INVALID_X_API_KEY',
        message: 'Header X-API-Key tidak cocok atau belum disertakan.',
      },
    };
  }

  if (!addons.restApi.allowedEndpoints.includes(endpoint)) {
    return {
      status: 403,
      ok: false,
      payload: {
        error: 'ENDPOINT_NOT_ALLOWED',
        message: `Endpoint "${endpoint}" tidak diizinkan pada konfigurasi REST API situs ini.`,
      },
    };
  }

  if (endpoint === 'posts') {
    const publishedPosts = site.posts.filter((p) => p.status === 'published');
    return {
      status: 200,
      ok: true,
      payload: {
        version: 'v1',
        site: site.hostname,
        endpoint: 'posts',
        authenticatedViaKey: Boolean(keyValid),
        count: publishedPosts.length,
        items: publishedPosts.map((p) => ({
          id: p.id,
          slug: p.slug,
          title: p.title,
          excerpt: p.excerpt,
          authorName: p.authorName,
          tags: p.tags,
          publishedAt: p.publishedAt,
        })),
      },
    };
  }

  if (endpoint === 'products') {
    const activeProducts = site.products.filter((p) => p.status === 'active');
    return {
      status: 200,
      ok: true,
      payload: {
        version: 'v1',
        site: site.hostname,
        endpoint: 'products',
        authenticatedViaKey: Boolean(keyValid),
        count: activeProducts.length,
        items: activeProducts.map((p) => ({
          id: p.id,
          sku: p.sku,
          name: p.name,
          category: p.category,
          priceIdr: p.priceIdr,
          stock: p.stock,
          summary: p.summary,
        })),
      },
    };
  }

  if (endpoint === 'reviews') {
    return {
      status: 200,
      ok: true,
      payload: {
        version: 'v1',
        site: site.hostname,
        endpoint: 'reviews',
        enabled: addons.readerReviews.enabled,
        count: addons.readerReviews.entries.length,
        items: addons.readerReviews.entries,
      },
    };
  }

  if (endpoint === 'tickets') {
    return {
      status: 200,
      ok: true,
      payload: {
        version: 'v1',
        site: site.hostname,
        endpoint: 'tickets',
        enabled: addons.supportTickets.enabled,
        count: addons.supportTickets.tickets.length,
        items: addons.supportTickets.tickets.map((t) => ({
          ticketId: t.ticketId,
          category: t.category,
          subject: t.subject,
          status: t.status,
          createdAt: t.createdAt,
        })),
      },
    };
  }

  return {
    status: 200,
    ok: true,
    payload: {
      version: 'v1',
      site: {
        id: site.id,
        name: site.name,
        hostname: site.hostname,
        service: site.service,
        status: site.status,
        seoTitle: site.seoTitle,
        seoDescription: site.seoDescription,
      },
      modules: {
        readerReviewsEnabled: addons.readerReviews.enabled,
        supportTicketsEnabled: addons.supportTickets.enabled,
        preferredMultiCdn: addons.multiCdn.preferredProvider,
      },
      counts: {
        blocks: site.blocks.length,
        posts: site.posts.length,
        products: site.products.length,
      },
    },
  };
}
