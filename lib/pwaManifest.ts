import { resolvePortalBrandFromHostHeader, getServiceBrandMeta } from './serviceBrand';
import type { Language, PortalHost, ServiceType, SiteStatus } from './types';

export interface WebManifestIcon {
  src: string;
  sizes: string;
  type: 'image/png';
  purpose: 'any' | 'maskable';
}

export interface WebManifestShortcut {
  name: string;
  short_name: string;
  description: string;
  url: string;
  icons: WebManifestIcon[];
}

export interface PortalWebManifest {
  id: string;
  name: string;
  short_name: string;
  description: string;
  start_url: string;
  scope: string;
  display: 'standalone';
  display_override: Array<'window-controls-overlay' | 'standalone'>;
  orientation: 'any';
  background_color: string;
  theme_color: string;
  lang: string;
  categories: string[];
  icons: WebManifestIcon[];
  shortcuts: WebManifestShortcut[];
}

export const PWA_ASSET_VERSION = '3';

export const PORTAL_SHORT_NAMES: Record<ServiceType, string> = {
  builder: 'VZ Builder',
  business: 'VZ Business',
  blog: 'VZ Go-Blog',
};

const PORTAL_BACKGROUND_COLORS: Record<ServiceType, string> = {
  builder: '#0B0D11',
  business: '#04261E',
  blog: '#141236',
};

export function withPwaAssetVersion(path: string): string {
  const separator = path.includes('?') ? '&' : '?';
  return `${path}${separator}v=${PWA_ASSET_VERSION}`;
}

export function resolvePortalServiceFromQueryOrHost(
  portalQuery?: string | null,
  hostHeader?: string | null
): { service: ServiceType; host: PortalHost } {
  const normalizedQuery = (portalQuery || '').trim().toLowerCase();
  if (normalizedQuery === 'builder' || normalizedQuery === 'builder.vz.gay') {
    return { service: 'builder', host: 'builder.vz.gay' };
  }
  if (normalizedQuery === 'business' || normalizedQuery === 'business.vz.gay') {
    return { service: 'business', host: 'business.vz.gay' };
  }
  if (normalizedQuery === 'blog' || normalizedQuery === 'go-blog' || normalizedQuery === 'go-blog.vz.gay') {
    return { service: 'blog', host: 'go-blog.vz.gay' };
  }

  const brand = resolvePortalBrandFromHostHeader(hostHeader || 'builder.vz.gay');
  return { service: brand.service, host: brand.host };
}

export function buildPortalWebManifest(options: {
  portalQuery?: string | null;
  hostHeader?: string | null;
}): PortalWebManifest {
  const { service } = resolvePortalServiceFromQueryOrHost(
    options.portalQuery,
    options.hostHeader
  );
  const brand = getServiceBrandMeta(service);
  const shortName = PORTAL_SHORT_NAMES[service];
  const backgroundColor = PORTAL_BACKGROUND_COLORS[service];
  const icon192 = withPwaAssetVersion(brand.pwaIcon192Path);
  const icon512 = withPwaAssetVersion(brand.pwaIcon512Path);
  const iconMaskable512 = withPwaAssetVersion(brand.pwaIconMaskable512Path);

  const icons: WebManifestIcon[] = [
    {
      src: icon192,
      sizes: '192x192',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: icon512,
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: iconMaskable512,
      sizes: '512x512',
      type: 'image/png',
      purpose: 'maskable',
    },
  ];

  return {
    id: `/?app=${service}`,
    name: `${brand.brandName} — ${brand.tagline}`,
    short_name: shortName,
    description: brand.seoDescription,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    display_override: ['window-controls-overlay', 'standalone'],
    orientation: 'any',
    background_color: backgroundColor,
    theme_color: brand.themeColor,
    lang: 'id',
    categories: ['productivity', 'developer', 'business'],
    icons,
    shortcuts: [
      {
        name: 'Buat Situs Baru',
        short_name: 'Buat Baru',
        description: 'Buka ruang kerja untuk membuat situs atau subdomain baru.',
        url: '/?action=create',
        icons: [
          {
            src: icon192,
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
        ],
      },
      {
        name: 'Manajer Aset & Media',
        short_name: 'Aset Media',
        description: 'Kelola gambar dan berkas Multi-CDN lintas situs.',
        url: '/?view=assets',
        icons: [
          {
            src: icon192,
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
        ],
      },
    ],
  };
}

export type PwaPlatformKind =
  | 'ios_safari'
  | 'ipados_safari'
  | 'macos_safari'
  | 'android_firefox'
  | 'chromium_android'
  | 'chromium_desktop'
  | 'desktop_firefox'
  | 'other';

export function detectPwaPlatform(userAgent: string, maxTouchPoints = 0): PwaPlatformKind {
  const ua = (userAgent || '').toLowerCase();
  const isIPad =
    /ipad/.test(ua) || (/macintosh/.test(ua) && maxTouchPoints > 1);
  if (isIPad) return 'ipados_safari';
  if (/iphone|ipod/.test(ua)) return 'ios_safari';

  const isAndroid = /android/.test(ua);
  const isFirefox = /firefox|fxios/.test(ua);
  const isChromium = /chrome|chromium|crios|edg\/|edga|opr\/|samsungbrowser|brave/.test(ua);
  const isSafari = /safari/.test(ua) && !isChromium && !isFirefox;

  if (isAndroid && isFirefox) return 'android_firefox';
  if (isAndroid && isChromium) return 'chromium_android';
  if (isAndroid) return 'chromium_android';
  if (/macintosh|mac os x/.test(ua) && isSafari) return 'macos_safari';
  if (isFirefox) return 'desktop_firefox';
  if (isChromium) return 'chromium_desktop';
  return 'other';
}

export interface DraftButtonState {
  mode: 'save_draft' | 'switch_to_draft';
  label: string;
  shortLabel: string;
  title: string;
}

/**
 * Computes dynamic TopBar draft button copy:
 * - When site is `published` -> "Ubah ke Draf" / "Switch to Draft"
 * - When site is `draft` (including immediately after switching from published) -> "Simpan Draf" / "Save Draft"
 */
export function resolveDraftButtonState(
  status: SiteStatus | undefined,
  savingDraft: boolean,
  lang: Language
): DraftButtonState {
  const isPublished = status === 'published';
  if (isPublished) {
    return {
      mode: 'switch_to_draft',
      label: savingDraft
        ? lang === 'id'
          ? 'Mengubah...'
          : 'Switching...'
        : lang === 'id'
          ? 'Ubah ke Draf'
          : 'Switch to Draft',
      shortLabel: savingDraft ? '...' : lang === 'id' ? 'Ke Draf' : 'To Draft',
      title:
        lang === 'id'
          ? 'Ubah status situs terbit ini kembali ke mode Draf'
          : 'Switch this published site back to Draft mode',
    };
  }

  return {
    mode: 'save_draft',
    label: savingDraft
      ? lang === 'id'
        ? 'Menyimpan...'
        : 'Saving...'
      : lang === 'id'
        ? 'Simpan Draf'
        : 'Save Draft',
    shortLabel: savingDraft ? '...' : lang === 'id' ? 'Draf' : 'Draft',
    title:
      lang === 'id'
        ? 'Simpan perubahan terbaru sebagai Draf'
        : 'Save latest changes as Draft',
  };
}

export type CodeStudioPaneId = 'tree' | 'code' | 'preview';

export interface CodeStudioPaneVisibility {
  tree: boolean;
  code: boolean;
  preview: boolean;
}

export const DEFAULT_CODE_STUDIO_PANES: CodeStudioPaneVisibility = {
  tree: true,
  code: true,
  preview: true,
};

export function countVisibleCodeStudioPanes(visibility: CodeStudioPaneVisibility): number {
  return (
    (visibility.tree ? 1 : 0) +
    (visibility.code ? 1 : 0) +
    (visibility.preview ? 1 : 0)
  );
}

/**
 * Toggles visibility of a Code Studio pane while guaranteeing at least 1 pane stays visible.
 */
export function toggleCodeStudioPane(
  current: CodeStudioPaneVisibility,
  pane: CodeStudioPaneId
): CodeStudioPaneVisibility {
  const isCurrentlyVisible = current[pane];
  if (isCurrentlyVisible && countVisibleCodeStudioPanes(current) <= 1) {
    return current;
  }
  return {
    ...current,
    [pane]: !isCurrentlyVisible,
  };
}

export type CodeStudioPreviewDevice = 'desktop' | 'tablet' | 'mobile';

export interface CodeStudioPreviewDeviceSpec {
  id: CodeStudioPreviewDevice;
  labelId: string;
  labelEn: string;
  widthCss: string;
  widthBadge: string;
  frameWidthPx: number | null;
}

export function getCodeStudioPreviewDeviceSpec(
  device: CodeStudioPreviewDevice
): CodeStudioPreviewDeviceSpec {
  if (device === 'tablet') {
    return {
      id: 'tablet',
      labelId: 'Tab',
      labelEn: 'Tab',
      widthCss: '768px',
      widthBadge: '768px',
      frameWidthPx: 768,
    };
  }
  if (device === 'mobile') {
    return {
      id: 'mobile',
      labelId: 'Mobile',
      labelEn: 'Mobile',
      widthCss: '390px',
      widthBadge: '390px',
      frameWidthPx: 390,
    };
  }
  return {
    id: 'desktop',
    labelId: 'Desktop',
    labelEn: 'Desktop',
    widthCss: '100%',
    widthBadge: '100%',
    frameWidthPx: null,
  };
}
