'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  getAuth0AccessToken,
  initializeAuth0Session,
  loginWithAuth0,
  logoutFromAuth0,
  trySilentVzSso,
} from '@/lib/auth0Client';
import type { Auth0PublicConfig, Auth0RawProfile } from '@/lib/auth0Helpers';
import { appendAuditLogs } from '@/lib/auditLog';
import {
  resolveIncomingHost,
  resolvePortalNavigationAction,
} from '@/lib/domainRules';
import {
  CURRENT_LEGAL_VERSION,
  findValidLegalConsentRecord,
  readCachedLegalConsent,
  upsertLegalConsentRecord,
  writeCachedLegalConsent,
} from '@/lib/legalConsent';
import { PORTAL_SHORT_NAMES, withPwaAssetVersion } from '@/lib/pwaManifest';
import { computeAccountStorageUsage } from '@/lib/recycleBin';
import {
  clearCurrentHostBrowserStorage,
  readScopedLocalStorage,
  STORAGE_KEY_EDITOR_SIDEBAR,
  STORAGE_KEY_THEME,
  writeScopedLocalStorage,
} from '@/lib/scopedStorage';
import { getPortalBrandMeta } from '@/lib/serviceBrand';
import { listIncomingSiteTransfersForActor } from '@/lib/siteOwnershipTransfer';
import type {
  ActiveWorkspaceView,
  AuthSessionUser,
  AutoPostJob,
  AutoPostLog,
  IncomingSiteTransferSummary,
  Language,
  LegalConsentRecord,
  LegalTabId,
  MediaFolder,
  PortalHost,
  ServiceType,
  ShortlinkEntry,
  SiteCowVersionHistory,
  SiteMediaAsset,
  SiteProject,
  SiteStatus,
  StorageUsageSummary,
  ThemeMode,
  WildcardRootDomain,
  WorkspaceStoreData,
} from '@/lib/types';
import { AbuseInboxView } from './AbuseInboxView';
import { AuditLogView } from './AuditLogView';
import { Auth0Modal } from './Auth0Modal';
import { AutoPostView } from './AutoPostView';
import { BrandFooter } from './BrandFooter';
import { ConfirmDialog } from './ConfirmDialog';
import { CreateSiteModal } from './CreateSiteModal';
import { FirstLoginConsentModal } from './FirstLoginConsentModal';
import { ChangelogView, LegalCenterView } from './LegalCenterView';
import { MediaLibraryPanel } from './MediaLibraryPanel';
import { MobileBottomQuickBar, type QuickBarStudioTab } from './MobileBottomQuickBar';
import { OfflineIndicator, PWAInstallModal } from './PWAInstallModal';
import { RecycleBinView } from './RecycleBinView';
import { ServiceHealthView } from './ServiceHealthView';
import { ShortlinkModal, type ShortlinkModalTarget } from './ShortlinkModal';
import { Sidebar } from './Sidebar';
import { SiteVersionHistoryModal } from './SiteVersionHistoryModal';
import { TenantSiteRenderer } from './TenantSiteRenderer';
import { TopBar } from './TopBar';
import { VisualBuilder } from './VisualBuilder';
import { WorkspaceHub } from './WorkspaceHub';
import { usePWAInstall } from '@/lib/usePWAInstall';

interface BuilderShellProps {
  initialData: WorkspaceStoreData;
  initialHostHeader: string;
  auth0Config: Auth0PublicConfig;
  initialView?: ActiveWorkspaceView;
}

const themeListeners = new Set<() => void>();

function subscribeTheme(callback: () => void) {
  themeListeners.add(callback);
  return () => {
    themeListeners.delete(callback);
  };
}

function getClientThemeSnapshot(): ThemeMode {
  if (typeof document === 'undefined') return 'light';
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

function getServerThemeSnapshot(): ThemeMode {
  return 'light';
}

const editorSidebarListeners = new Set<() => void>();

function subscribeEditorSidebar(callback: () => void) {
  editorSidebarListeners.add(callback);
  return () => {
    editorSidebarListeners.delete(callback);
  };
}

function getClientEditorSidebarSnapshot(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    readScopedLocalStorage(STORAGE_KEY_EDITOR_SIDEBAR, {
      fallbackLegacyKey: STORAGE_KEY_EDITOR_SIDEBAR,
    }) === '1'
  );
}

function getServerEditorSidebarSnapshot(): boolean {
  return false;
}

export function BuilderShell({
  initialData,
  initialHostHeader,
  auth0Config,
  initialView,
}: BuilderShellProps) {
  const initialRoute = resolveIncomingHost(initialHostHeader);
  const initialTenantMatch =
    initialRoute.kind === 'tenant'
      ? initialData.sites.find(
          (s) => s.hostname.toLowerCase() === initialRoute.hostname.toLowerCase()
        ) ?? null
      : null;

  const [lang, setLang] = useState<Language>('id');
  const theme = useSyncExternalStore(
    subscribeTheme,
    getClientThemeSnapshot,
    getServerThemeSnapshot
  );
  const [activeHost, setActiveHost] = useState<PortalHost>(
    initialRoute.kind === 'portal' ? initialRoute.host : 'builder.vz.gay'
  );
  const [activeView, setActiveView] = useState<ActiveWorkspaceView>(
    initialView ?? (initialTenantMatch ? 'preview' : 'hub')
  );
  const [serviceFilter, setServiceFilter] = useState<ServiceType | 'all'>(
    initialRoute.kind === 'portal' ? initialRoute.defaultServiceFilter : 'all'
  );
  const [legalTab, setLegalTab] = useState<LegalTabId>('terms');

  const [sites, setSites] = useState<SiteProject[]>(initialData.sites);
  const [incomingTransfers, setIncomingTransfers] = useState<IncomingSiteTransferSummary[]>(() =>
    listIncomingSiteTransfersForActor(initialData.sites, null, {
      includeAllPendingForLocalPreview:
        initialHostHeader.split(':')[0].trim().toLowerCase() === 'localhost' ||
        initialHostHeader.split(':')[0].trim().toLowerCase() === '127.0.0.1' ||
        initialHostHeader.split(':')[0].trim().toLowerCase().endsWith('.run.app'),
    })
  );
  const [jobs, setJobs] = useState<AutoPostJob[]>(initialData.jobs);
  const [logs, setLogs] = useState<AutoPostLog[]>(initialData.logs);
  const [media, setMedia] = useState<SiteMediaAsset[]>(initialData.media ?? []);
  const [sharedWithMeMedia, setSharedWithMeMedia] = useState<SiteMediaAsset[]>([]);
  const [storageSummary, setStorageSummary] = useState<StorageUsageSummary>(() =>
    computeAccountStorageUsage(initialData.media ?? [])
  );
  const [trashedCount, setTrashedCount] = useState<number>(0);
  const [mediaFolders, setMediaFolders] = useState<MediaFolder[]>(
    initialData.mediaFolders ?? []
  );
  const [mediaSessionVersion, setMediaSessionVersion] = useState<number>(0);
  const mediaSyncEpochRef = useRef<number>(0);
  const [shortlinks, setShortlinks] = useState<ShortlinkEntry[]>(
    initialData.shortlinks ?? []
  );
  const [legalConsents, setLegalConsents] = useState<LegalConsentRecord[]>(
    initialData.legalConsents ?? []
  );

  const [activeSiteId, setActiveSiteId] = useState<string | null>(
    initialTenantMatch ? initialTenantMatch.id : null
  );
  const [savingSite, setSavingSite] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [deletingSiteBusy, setDeletingSiteBusy] = useState(false);
  const [deleteSiteCandidate, setDeleteSiteCandidate] = useState<SiteProject | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const editorSidebarCollapsed = useSyncExternalStore(
    subscribeEditorSidebar,
    getClientEditorSidebarSnapshot,
    getServerEditorSidebarSnapshot
  );
  const [createOpen, setCreateOpen] = useState(false);
  const [createPreset, setCreatePreset] = useState<ServiceType | undefined>(undefined);
  const [createPresetSlug, setCreatePresetSlug] = useState<string | undefined>(undefined);
  const [createPresetRootDomain, setCreatePresetRootDomain] = useState<
    WildcardRootDomain | undefined
  >(undefined);
  const [authOpen, setAuthOpen] = useState(false);
  const [pwaModalOpen, setPwaModalOpen] = useState(false);
  const [editorStudioTab, setEditorStudioTab] = useState<QuickBarStudioTab | null>(null);
  const [firstLoginConsentEmail, setFirstLoginConsentEmail] = useState<string | null>(null);
  const [shortlinkTarget, setShortlinkTarget] = useState<ShortlinkModalTarget | null>(null);

  const pwa = usePWAInstall();

  // Per-site Undo/Redo history stacks (bounded to 40 steps) + Btrfs CoW Version History state
  const [undoStacks, setUndoStacks] = useState<
    Record<string, { past: SiteProject[]; future: SiteProject[] }>
  >({});
  const [cowHistories, setCowHistories] = useState<Record<string, SiteCowVersionHistory>>(
    () => initialData.cowVersionHistories ?? {}
  );
  const [versionHistoryOpen, setVersionHistoryOpen] = useState(false);
  const [loadingVersionHistory, setLoadingVersionHistory] = useState(false);
  const [restoringVersion, setRestoringVersion] = useState(false);
  const [creatingCheckpoint, setCreatingCheckpoint] = useState(false);

  const [user, setUser] = useState<AuthSessionUser>({
    isAuthenticated: false,
    email: '',
    name: '',
    sub: '',
    provider: 'auth0_galbay',
  });
  const [rawAuth0Profile, setRawAuth0Profile] = useState<Auth0RawProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [ownerProbe, setOwnerProbe] = useState<{
    sub: string;
    isOwner: boolean;
    count: number;
  } | null>(null);

  const auth0Domain = auth0Config.domain;
  const auth0ClientId = auth0Config.clientId;
  const normalizedInitialHost = initialHostHeader.split(':')[0].trim().toLowerCase();
  const isLocalPreviewRuntime =
    normalizedInitialHost === 'localhost' ||
    normalizedInitialHost === '127.0.0.1' ||
    normalizedInitialHost === '::1' ||
    normalizedInitialHost.endsWith('.run.app');
  const requiresSsoAuth = Boolean(auth0ClientId) && !isLocalPreviewRuntime;
  const activeActorEmail = user.email || (!requiresSsoAuth ? 'nabhan@vz.gay' : '');

  const toggleEditorSidebar = useCallback(() => {
    const next = !getClientEditorSidebarSnapshot();
    writeScopedLocalStorage(STORAGE_KEY_EDITOR_SIDEBAR, next ? '1' : '0');
    editorSidebarListeners.forEach((listener) => listener());
  }, []);

  useEffect(() => {
    if (activeView !== 'editor') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === '\\') {
        event.preventDefault();
        toggleEditorSidebar();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeView, toggleEditorSidebar]);

  const isOwner =
    user.isAuthenticated &&
    ownerProbe !== null &&
    ownerProbe.sub === user.sub &&
    ownerProbe.isOwner;
  const ownerCheckDone =
    !user.isAuthenticated ||
    (ownerProbe !== null && ownerProbe.sub === user.sub);
  const abuseReportCount = isOwner && ownerProbe ? ownerProbe.count : 0;

  const clearAuthenticatedWorkspaceState = useCallback(() => {
    mediaSyncEpochRef.current += 1;
    setSites([]);
    setJobs([]);
    setLogs([]);
    setMedia([]);
    setSharedWithMeMedia([]);
    setMediaFolders([]);
    setShortlinks([]);
    setTrashedCount(0);
    setStorageSummary(computeAccountStorageUsage([]));
    setActiveSiteId(null);
    setOwnerProbe(null);
    setFirstLoginConsentEmail(null);
    setActiveView((prev) =>
      prev === 'editor' ||
      prev === 'assets' ||
      prev === 'autopost' ||
      prev === 'audit' ||
      prev === 'trash' ||
      prev === 'moderation'
        ? 'hub'
        : prev
    );
    clearCurrentHostBrowserStorage();
  }, []);

  const getAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = {};
    if (user.isAuthenticated) {
      try {
        const token = await getAuth0AccessToken({
          domain: auth0Domain,
          clientId: auth0ClientId,
        });
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }
      } catch {
        // ignore token refresh errors
      }
      if (user.email) {
        headers['x-vz-actor-email'] = user.email;
      }
    }
    return headers;
  }, [user.isAuthenticated, user.email, auth0Domain, auth0ClientId]);

  const ensureMediaSessionCookie = useCallback(async (): Promise<boolean> => {
    if (!user.isAuthenticated && requiresSsoAuth) {
      return false;
    }
    try {
      const headers = await getAuthHeaders();
      const sessionRes = await fetch('/api/auth/session', {
        method: 'POST',
        headers,
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (sessionRes.ok) {
        setMediaSessionVersion((v) => v + 1);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, [user.isAuthenticated, requiresSsoAuth, getAuthHeaders]);

  const refreshAccountMediaAndTrash = useCallback(async () => {
    const reqEpoch = ++mediaSyncEpochRef.current;
    if (!user.isAuthenticated && requiresSsoAuth) {
      return;
    }
    try {
      const headers = await getAuthHeaders();
      const [mediaRes, trashRes] = await Promise.all([
        fetch('/api/media/upload?scope=account', {
          headers,
          credentials: 'same-origin',
          cache: 'no-store',
        }),
        fetch('/api/trash', {
          headers,
          credentials: 'same-origin',
          cache: 'no-store',
        }),
      ]);
      if (reqEpoch !== mediaSyncEpochRef.current) return;
      if (mediaRes.status === 401) {
        setMedia([]);
        setSharedWithMeMedia([]);
        setMediaFolders([]);
        setStorageSummary(computeAccountStorageUsage([]));
      } else if (mediaRes.ok) {
        const mediaData = (await mediaRes.json()) as {
          media?: SiteMediaAsset[];
          sharedWithMe?: SiteMediaAsset[];
          folders?: MediaFolder[];
          storageSummary?: StorageUsageSummary;
        };
        if (reqEpoch !== mediaSyncEpochRef.current) return;
        if (Array.isArray(mediaData.media)) setMedia(mediaData.media);
        if (Array.isArray(mediaData.sharedWithMe)) setSharedWithMeMedia(mediaData.sharedWithMe);
        if (Array.isArray(mediaData.folders)) setMediaFolders(mediaData.folders);
        if (mediaData.storageSummary) setStorageSummary(mediaData.storageSummary);
      }
      if (trashRes.status === 401) {
        setTrashedCount(0);
      } else if (trashRes.ok) {
        const trashData = (await trashRes.json()) as { totalItems?: number };
        if (reqEpoch !== mediaSyncEpochRef.current) return;
        if (typeof trashData.totalItems === 'number') {
          setTrashedCount(trashData.totalItems);
        }
      }
    } catch {
      // ignore transient offline errors
    }
  }, [getAuthHeaders, user.isAuthenticated, requiresSsoAuth]);

  const refreshAccountSitesAndAutoPost = useCallback(async () => {
    if (!user.isAuthenticated && requiresSsoAuth) {
      return;
    }
    try {
      const headers = await getAuthHeaders();
      const [sitesRes, autopostRes] = await Promise.all([
        fetch('/api/sites', {
          headers,
          credentials: 'same-origin',
          cache: 'no-store',
        }),
        fetch('/api/autopost', {
          headers,
          credentials: 'same-origin',
          cache: 'no-store',
        }),
      ]);
      if (sitesRes.status === 401) {
        setSites([]);
        setIncomingTransfers([]);
      } else if (sitesRes.ok) {
        const sitesData = (await sitesRes.json()) as {
          sites?: SiteProject[];
          incomingTransfers?: IncomingSiteTransferSummary[];
        };
        if (Array.isArray(sitesData.sites)) {
          setSites(sitesData.sites);
        }
        if (Array.isArray(sitesData.incomingTransfers)) {
          setIncomingTransfers(sitesData.incomingTransfers);
        }
      }
      if (autopostRes.status === 401) {
        setJobs([]);
        setLogs([]);
      } else if (autopostRes.ok) {
        const apData = (await autopostRes.json()) as {
          jobs?: AutoPostJob[];
          logs?: AutoPostLog[];
        };
        if (Array.isArray(apData.jobs)) setJobs(apData.jobs);
        if (Array.isArray(apData.logs)) setLogs(apData.logs);
      }
    } catch {
      // ignore transient offline errors
    }
  }, [getAuthHeaders, user.isAuthenticated, requiresSsoAuth]);

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void (async () => {
        if (!user.isAuthenticated && requiresSsoAuth) {
          clearAuthenticatedWorkspaceState();
          try {
            await fetch('/api/auth/session', {
              method: 'DELETE',
              credentials: 'same-origin',
              cache: 'no-store',
            });
          } catch {
            // ignore offline cookie clear error
          }
          return;
        }

        await ensureMediaSessionCookie();
        if (!active) return;
        await Promise.all([
          refreshAccountSitesAndAutoPost(),
          refreshAccountMediaAndTrash(),
        ]);
      })();
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [
    authLoading,
    user.isAuthenticated,
    user.email,
    requiresSsoAuth,
    clearAuthenticatedWorkspaceState,
    ensureMediaSessionCookie,
    refreshAccountSitesAndAutoPost,
    refreshAccountMediaAndTrash,
  ]);

  useEffect(() => {
    const brand = getPortalBrandMeta(activeHost);
    document.title = brand.pageTitle;
    const icon64Href = withPwaAssetVersion(brand.pwaIcon64Path);
    const icon192Href = withPwaAssetVersion(brand.pwaIcon192Path);
    const icon512Href = withPwaAssetVersion(brand.pwaIcon512Path);
    const existingIcons = document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]');
    if (existingIcons.length > 0) {
      existingIcons.forEach((linkEl) => {
        const sizeAttr = (linkEl.getAttribute('sizes') || '').trim();
        if (sizeAttr === '512x512') {
          linkEl.href = icon512Href;
        } else if (sizeAttr === '192x192') {
          linkEl.href = icon192Href;
        } else {
          linkEl.href = icon64Href;
        }
        linkEl.type = 'image/png';
      });
    } else {
      const linkEl = document.createElement('link');
      linkEl.rel = 'icon';
      linkEl.type = 'image/png';
      linkEl.sizes.value = '64x64';
      linkEl.href = icon64Href;
      document.head.appendChild(linkEl);
    }

    // Keep dynamic Web App Manifest, Apple Touch Icon & Apple Title aligned with active portal host
    const manifestHref = `/api/pwa-manifest?portal=${brand.service}`;
    const existingManifest = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (existingManifest) {
      existingManifest.href = manifestHref;
    } else {
      const manifestLink = document.createElement('link');
      manifestLink.rel = 'manifest';
      manifestLink.href = manifestHref;
      document.head.appendChild(manifestLink);
    }

    const appleIconHref = withPwaAssetVersion(brand.pwaIcon180Path);
    const existingAppleIcon = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
    if (existingAppleIcon) {
      existingAppleIcon.href = appleIconHref;
    } else {
      const appleLink = document.createElement('link');
      appleLink.rel = 'apple-touch-icon';
      appleLink.href = appleIconHref;
      document.head.appendChild(appleLink);
    }

    const appleTitleMeta = document.querySelector<HTMLMetaElement>(
      'meta[name="apple-mobile-web-app-title"]'
    );
    if (appleTitleMeta) {
      appleTitleMeta.content = PORTAL_SHORT_NAMES[brand.service];
    }
  }, [activeHost]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const result = await initializeAuth0Session({
        domain: auth0Domain,
        clientId: auth0ClientId,
      });
      if (!active) return;

      setUser(result.user);
      setRawAuth0Profile(result.rawProfile);
      setAuthError(result.error);
      setAuthLoading(false);

      if (result.error) {
        setAuthOpen(true);
      } else if (result.handledCallback && result.user.isAuthenticated) {
        const label = result.user.email || result.user.name;
        setToastMessage(`Masuk sebagai ${label}`);
        setTimeout(() => {
          setToastMessage((prev) => (prev === `Masuk sebagai ${label}` ? null : prev));
        }, 3400);
      } else if (!result.user.isAuthenticated) {
        const silent = await trySilentVzSso({
          domain: auth0Domain,
          clientId: auth0ClientId,
        });
        if (active && silent && silent.user.isAuthenticated) {
          setUser(silent.user);
          setRawAuth0Profile(silent.rawProfile);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [auth0Domain, auth0ClientId]);

  useEffect(() => {
    if (!user.isAuthenticated) return;
    let active = true;
    const currentSub = user.sub;

    void (async () => {
      try {
        const token = await getAuth0AccessToken({
          domain: auth0Domain,
          clientId: auth0ClientId,
        });
        if (!active) return;
        if (!token) {
          setOwnerProbe({ sub: currentSub, isOwner: false, count: 0 });
          return;
        }
        const res = await fetch('/api/admin/abuse-reports?mode=probe', {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/json',
          },
          cache: 'no-store',
        });
        if (!active) return;
        if (res.ok) {
          const data = (await res.json()) as { isOwner?: boolean; count?: number };
          setOwnerProbe({
            sub: currentSub,
            isOwner: Boolean(data.isOwner),
            count: typeof data.count === 'number' ? data.count : 0,
          });
        } else {
          setOwnerProbe({ sub: currentSub, isOwner: false, count: 0 });
        }
      } catch {
        if (active) {
          setOwnerProbe({ sub: currentSub, isOwner: false, count: 0 });
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [user.isAuthenticated, user.sub, auth0Domain, auth0ClientId]);

  // Verify server & browser consent state whenever an SSO user logs in
  useEffect(() => {
    if (!user.isAuthenticated || !user.email) {
      return;
    }

    let active = true;
    const email = user.email;

    void (async () => {
      const cached = readCachedLegalConsent(email);
      try {
        const authHeaders = await getAuthHeaders();
        const res = await fetch(
          `/api/legal/consent?email=${encodeURIComponent(email)}`,
          { cache: 'no-store', headers: authHeaders }
        );
        if (!active) return;
        if (res.ok) {
          const data = (await res.json()) as {
            hasAccepted?: boolean;
            record?: LegalConsentRecord | null;
          };
          if (data.hasAccepted && data.record) {
            writeCachedLegalConsent(data.record);
            setLegalConsents((prev) => upsertLegalConsentRecord(prev, data.record!));
            setFirstLoginConsentEmail(null);
          } else if (cached && cached.legalVersion === CURRENT_LEGAL_VERSION) {
            setLegalConsents((prev) => upsertLegalConsentRecord(prev, cached));
            setFirstLoginConsentEmail(null);
          } else {
            setFirstLoginConsentEmail(email);
          }
        }
      } catch {
        if (!active) return;
        if (cached && cached.legalVersion === CURRENT_LEGAL_VERSION) {
          setLegalConsents((prev) => upsertLegalConsentRecord(prev, cached));
          setFirstLoginConsentEmail(null);
        } else {
          setFirstLoginConsentEmail(email);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [user.isAuthenticated, user.email, getAuthHeaders]);

  useEffect(() => {
    document.title =
      activeView === 'moderation'
        ? `Kotak Masuk Abuse — ${getPortalBrandMeta(activeHost).brandName}`
        : activeView === 'health'
          ? `Service Health — ${getPortalBrandMeta(activeHost).brandName}`
          : activeView === 'trash'
            ? `Recycle Bin — ${getPortalBrandMeta(activeHost).brandName}`
            : activeView === 'audit'
              ? `Audit Log — ${getPortalBrandMeta(activeHost).brandName}`
              : getPortalBrandMeta(activeHost).pageTitle;
  }, [activeHost, activeView]);

  // Sync SPA workspace views with Browser History API so hardware/mobile Back button
  // returns cleanly to Hub instead of exiting/closing the browser tab.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const existingState =
      window.history.state && typeof window.history.state === 'object'
        ? (window.history.state as Record<string, unknown>)
        : {};
    if (!('vzView' in existingState)) {
      window.history.replaceState(
        { ...existingState, vzView: activeView, vzSiteId: activeSiteId },
        '',
        window.location.pathname + window.location.search
      );
    }

    const syncViewFromBrowserHistory = (rawState: unknown) => {
      const hash = window.location.hash || '';
      if (hash.startsWith('#editor-')) {
        const siteIdFromHash = decodeURIComponent(hash.slice('#editor-'.length));
        if (siteIdFromHash) setActiveSiteId(siteIdFromHash);
        setActiveView('editor');
        return;
      }
      if (hash.startsWith('#preview-')) {
        const siteIdFromHash = decodeURIComponent(hash.slice('#preview-'.length));
        if (siteIdFromHash) setActiveSiteId(siteIdFromHash);
        setActiveView('preview');
        return;
      }

      const state = rawState as {
        vzView?: ActiveWorkspaceView;
        vzSiteId?: string | null;
      } | null;
      if (
        state &&
        typeof state.vzView === 'string' &&
        state.vzView !== 'editor' &&
        state.vzView !== 'preview'
      ) {
        setActiveView(state.vzView);
        if (state.vzSiteId !== undefined) {
          setActiveSiteId(state.vzSiteId);
        }
      } else {
        setActiveView('hub');
      }
    };

    const handlePopState = (event: PopStateEvent) => {
      syncViewFromBrowserHistory(event.state);
    };
    const handleHashChange = () => {
      syncViewFromBrowserHistory(window.history.state);
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('hashchange', handleHashChange);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('hashchange', handleHashChange);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const navigateView = useCallback(
    (
      nextView: ActiveWorkspaceView,
      options?: { siteId?: string | null; replace?: boolean }
    ) => {
      const nextSiteId =
        options && 'siteId' in options ? (options.siteId ?? null) : activeSiteId;
      if (options && 'siteId' in options) {
        setActiveSiteId(nextSiteId);
        if (nextSiteId !== activeSiteId) {
          setEditorStudioTab(null);
        }
      }
      setActiveView(nextView);

      if (typeof window !== 'undefined') {
        const targetPath = nextView === 'moderation' ? '/moderation' : '/';
        const nextUrl =
          nextView === 'editor' && nextSiteId
            ? `${targetPath}#editor-${encodeURIComponent(nextSiteId)}`
            : nextView === 'preview' && nextSiteId
              ? `${targetPath}#preview-${encodeURIComponent(nextSiteId)}`
              : targetPath;
        const baseState =
          window.history.state && typeof window.history.state === 'object'
            ? (window.history.state as Record<string, unknown>)
            : {};
        const historyPayload = { ...baseState, vzView: nextView, vzSiteId: nextSiteId };
        if (options?.replace) {
          window.history.replaceState(historyPayload, '', nextUrl);
        } else {
          window.history.pushState(historyPayload, '', nextUrl);
        }
      }
    },
    [activeSiteId]
  );

  const handleAbuseCountChange = useCallback((nextCount: number) => {
    setOwnerProbe((prev) => (prev ? { ...prev, count: nextCount } : prev));
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3400);
  };

  const toggleTheme = () => {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    if (next === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    writeScopedLocalStorage(STORAGE_KEY_THEME, next);
    themeListeners.forEach((listener) => listener());
  };

  const activeSite = sites.find((s) => s.id === activeSiteId) ?? null;
  const activeSiteStack = activeSite ? undoStacks[activeSite.id] : undefined;
  const canUndoActiveSite = Boolean(activeSiteStack && activeSiteStack.past.length > 0);
  const canRedoActiveSite = Boolean(activeSiteStack && activeSiteStack.future.length > 0);
  const activeSiteCowHistory = activeSite ? (cowHistories[activeSite.id] ?? null) : null;

  const handleSiteDraftChange = useCallback((updated: SiteProject) => {
    setSites((prevSites) => {
      const current = prevSites.find((s) => s.id === updated.id);
      if (current) {
        setUndoStacks((prevStacks) => {
          const existing = prevStacks[updated.id] ?? { past: [], future: [] };
          const nextPast = [...existing.past, current].slice(-40);
          return {
            ...prevStacks,
            [updated.id]: { past: nextPast, future: [] },
          };
        });
      }
      return prevSites.map((s) => (s.id === updated.id ? updated : s));
    });
  }, []);

  const handleUndoActiveSite = useCallback(() => {
    if (!activeSite) return;
    const siteId = activeSite.id;
    const stack = undoStacks[siteId];
    if (!stack || stack.past.length === 0) return;
    const previous = stack.past[stack.past.length - 1];
    const nextPast = stack.past.slice(0, -1);
    const nextFuture = [activeSite, ...stack.future].slice(0, 40);
    setUndoStacks((prev) => ({
      ...prev,
      [siteId]: { past: nextPast, future: nextFuture },
    }));
    setSites((prev) => prev.map((s) => (s.id === siteId ? previous : s)));
  }, [activeSite, undoStacks]);

  const handleRedoActiveSite = useCallback(() => {
    if (!activeSite) return;
    const siteId = activeSite.id;
    const stack = undoStacks[siteId];
    if (!stack || stack.future.length === 0) return;
    const nextSnapshot = stack.future[0];
    const nextFuture = stack.future.slice(1);
    const nextPast = [...stack.past, activeSite].slice(-40);
    setUndoStacks((prev) => ({
      ...prev,
      [siteId]: { past: nextPast, future: nextFuture },
    }));
    setSites((prev) => prev.map((s) => (s.id === siteId ? nextSnapshot : s)));
  }, [activeSite, undoStacks]);

  // Global keyboard shortcuts Ctrl+Z / Ctrl+Y / Cmd+Shift+Z for editor canvas Undo/Redo
  useEffect(() => {
    if (activeView !== 'editor' || !activeSite) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || target?.isContentEditable) {
        return;
      }
      if (!(event.ctrlKey || event.metaKey)) return;
      const key = event.key.toLowerCase();
      if (key === 'z' && !event.shiftKey) {
        if (canUndoActiveSite) {
          event.preventDefault();
          handleUndoActiveSite();
        }
      } else if (key === 'y' || (key === 'z' && event.shiftKey)) {
        if (canRedoActiveSite) {
          event.preventDefault();
          handleRedoActiveSite();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeView,
    activeSite,
    canUndoActiveSite,
    canRedoActiveSite,
    handleUndoActiveSite,
    handleRedoActiveSite,
  ]);

  const fetchSiteCowHistory = useCallback(
    async (siteId: string) => {
      setLoadingVersionHistory(true);
      try {
        const headers = await getAuthHeaders();
        const res = await fetch(`/api/sites/${encodeURIComponent(siteId)}/versions`, {
          headers,
          credentials: 'same-origin',
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = (await res.json()) as { history?: SiteCowVersionHistory };
        if (data.history) {
          setCowHistories((prev) => ({ ...prev, [siteId]: data.history! }));
        }
      } catch {
        // ignore transient offline error
      } finally {
        setLoadingVersionHistory(false);
      }
    },
    [getAuthHeaders]
  );

  // Hydrate CoW version history whenever opening a site in the editor
  useEffect(() => {
    if (activeView !== 'editor' || !activeSiteId) return;
    const timer = window.setTimeout(() => {
      void fetchSiteCowHistory(activeSiteId);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [activeView, activeSiteId, fetchSiteCowHistory]);

  const commitSiteCowSnapshot = useCallback(
    async (
      targetSite: SiteProject,
      actionType:
        | 'blocks_updated'
        | 'code_updated'
        | 'design_updated'
        | 'template_applied'
        | 'content_updated'
        | 'settings_updated'
        | 'manual_checkpoint',
      summary: string,
      allowCoalesce = true
    ) => {
      try {
        const headers = await getAuthHeaders();
        const res = await fetch(`/api/sites/${encodeURIComponent(targetSite.id)}/versions`, {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({
            action: 'commit',
            actionType,
            summary,
            siteSnapshot: targetSite,
            allowCoalesce,
          }),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as {
          history?: SiteCowVersionHistory;
          committed?: boolean;
        };
        if (data.history) {
          setCowHistories((prev) => ({ ...prev, [targetSite.id]: data.history! }));
        }
        return data;
      } catch {
        return null;
      }
    },
    [getAuthHeaders]
  );

  const fetchSiteVersionPreview = useCallback(
    async (versionNumber: number): Promise<SiteProject | null> => {
      if (!activeSite) return null;
      try {
        const headers = await getAuthHeaders();
        const res = await fetch(
          `/api/sites/${encodeURIComponent(activeSite.id)}/versions?version=${encodeURIComponent(
            String(versionNumber)
          )}`,
          {
            headers,
            credentials: 'same-origin',
            cache: 'no-store',
          }
        );
        if (!res.ok) return null;
        const data = (await res.json()) as { reconstructedSite?: SiteProject };
        return data.reconstructedSite ?? null;
      } catch {
        return null;
      }
    },
    [activeSite, getAuthHeaders]
  );

  const handleRestoreSiteVersion = useCallback(
    async (versionNumber: number) => {
      if (!activeSite) return;
      setRestoringVersion(true);
      try {
        const headers = await getAuthHeaders();
        const res = await fetch(`/api/sites/${encodeURIComponent(activeSite.id)}/versions`, {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({
            action: 'restore',
            targetVersion: versionNumber,
          }),
        });
        const data = (await res.json()) as {
          site?: SiteProject;
          history?: SiteCowVersionHistory;
          auditLog?: AutoPostLog;
          error?: string;
        };
        if (!res.ok || !data.site) {
          showToast(data.error ?? 'Gagal memulihkan versi situs.');
          return;
        }
        const restoredSite = data.site;
        setSites((prev) => prev.map((s) => (s.id === restoredSite.id ? restoredSite : s)));
        if (data.history) {
          setCowHistories((prev) => ({ ...prev, [restoredSite.id]: data.history! }));
        }
        if (data.auditLog) {
          setLogs((prev) => appendAuditLogs(prev, [data.auditLog!]));
        }
        setUndoStacks((prev) => ({
          ...prev,
          [restoredSite.id]: {
            past: [...(prev[restoredSite.id]?.past ?? []), activeSite].slice(-40),
            future: [],
          },
        }));
        setVersionHistoryOpen(false);
        showToast(
          lang === 'id'
            ? `Situs "${restoredSite.name}" berhasil dipulihkan ke versi v${versionNumber}.`
            : `Site "${restoredSite.name}" restored to version v${versionNumber}.`
        );
      } catch {
        showToast('Kesalahan jaringan saat memulihkan versi situs.');
      } finally {
        setRestoringVersion(false);
      }
    },
    [activeSite, getAuthHeaders, lang]
  );

  const handleCreateManualCheckpoint = useCallback(
    async (label: string) => {
      if (!activeSite) return;
      setCreatingCheckpoint(true);
      try {
        const result = await commitSiteCowSnapshot(
          activeSite,
          'manual_checkpoint',
          label,
          false
        );
        if (result?.committed) {
          showToast(
            lang === 'id'
              ? `Checkpoint versi v${result.history?.latestVersion ?? ''} tersimpan.`
              : `Checkpoint v${result.history?.latestVersion ?? ''} saved.`
          );
        } else {
          showToast(
            lang === 'id'
              ? 'Tidak ada perubahan baru dibandingkan versi terakhir.'
              : 'No new changes since the latest version.'
          );
        }
      } finally {
        setCreatingCheckpoint(false);
      }
    },
    [activeSite, commitSiteCowSnapshot, lang]
  );

  const handleChangeHost = (nextHost: PortalHost) => {
    if (typeof window !== 'undefined') {
      const action = resolvePortalNavigationAction(window.location.hostname, nextHost);
      if (action.mode === 'redirect') {
        window.location.href = action.href;
        return;
      }
    }

    setActiveHost(nextHost);
    const resolved = resolveIncomingHost(nextHost);
    if (resolved.kind === 'portal') {
      setServiceFilter(resolved.defaultServiceFilter);
      setActiveView('hub');
    }
  };

  const handleSaveSite = async (
    updated: SiteProject,
    targetStatus: SiteStatus = 'published',
    collabClientId?: string
  ): Promise<boolean> => {
    const isDraft = targetStatus === 'draft';
    if (isDraft) {
      setSavingDraft(true);
    } else {
      setSavingSite(true);
    }
    try {
      const authHeaders = await getAuthHeaders();
      const reqHeaders: Record<string, string> = {
        ...authHeaders,
        'Content-Type': 'application/json',
      };
      if (collabClientId) {
        reqHeaders['x-vz-collab-client'] = collabClientId;
      }

      const res = await fetch(`/api/sites/${encodeURIComponent(updated.id)}`, {
        method: 'PATCH',
        headers: reqHeaders,
        body: JSON.stringify({
          ...updated,
          status: targetStatus,
        }),
      });
      const data = (await res.json()) as {
        site?: SiteProject;
        auditLogs?: AutoPostLog[];
        availabilityWarning?: string | null;
        error?: string;
      };
      if (!res.ok || !data.site) {
        showToast(data.error ?? 'Gagal menyimpan situs.');
        return false;
      }
      setSites((prev) => prev.map((s) => (s.id === data.site!.id ? data.site! : s)));
      if (Array.isArray(data.auditLogs) && data.auditLogs.length > 0) {
        setLogs((prev) => appendAuditLogs(prev, data.auditLogs!));
      }
      // Record incremental Btrfs-style CoW revision on every successful Draft Save or Publish
      void commitSiteCowSnapshot(
        data.site,
        isDraft ? 'blocks_updated' : 'manual_checkpoint',
        isDraft
          ? `Simpan Draf (${data.site.blocks.length} blok · ${data.site.posts.length} artikel)`
          : `Publikasi Situs (${data.site.hostname})`,
        isDraft
      );
      const wasPublished = updated.status === 'published';
      if (isDraft) {
        showToast(
          wasPublished
            ? lang === 'id'
              ? `Situs "${data.site.name}" diubah kembali ke mode Draf.`
              : `Site "${data.site.name}" switched back to Draft mode.`
            : lang === 'id'
              ? `Draf "${data.site.name}" berhasil disimpan (belum dipublikasikan ke publik).`
              : `Draft "${data.site.name}" saved (not publicly live).`
        );
      } else {
        showToast(
          data.availabilityWarning
            ? `Dipublikasikan ke https://${data.site.hostname} (Peringatan probe DNS/HTTP timeout)`
            : `Dipublikasikan ke https://${data.site.hostname}`
        );
      }
      return true;
    } catch {
      showToast('Kesalahan jaringan saat menyimpan perubahan situs.');
      return false;
    } finally {
      if (isDraft) {
        setSavingDraft(false);
      } else {
        setSavingSite(false);
      }
    }
  };

  const requestDeleteSite = (siteId: string) => {
    const target = sites.find((s) => s.id === siteId) ?? null;
    if (target) {
      setDeleteSiteCandidate(target);
    }
  };

  const confirmSoftDeleteSite = async () => {
    if (!deleteSiteCandidate) return;
    setDeletingSiteBusy(true);
    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch(`/api/sites/${encodeURIComponent(deleteSiteCandidate.id)}`, {
        method: 'DELETE',
        headers: authHeaders,
      });
      const data = (await res.json()) as { auditLogs?: AutoPostLog[]; error?: string };
      if (!res.ok) {
        showToast(data.error ?? 'Gagal memindahkan situs ke Recycle Bin.');
        return;
      }
      const removedId = deleteSiteCandidate.id;
      const removedName = deleteSiteCandidate.name;
      setSites((prev) => prev.filter((s) => s.id !== removedId));
      setJobs((prev) => prev.filter((j) => j.siteId !== removedId));
      if (Array.isArray(data.auditLogs) && data.auditLogs.length > 0) {
        setLogs((prev) => appendAuditLogs(prev, data.auditLogs!));
      }
      setTrashedCount((prev) => prev + 1);
      if (activeSiteId === removedId) {
        setActiveSiteId(null);
        setActiveView('hub');
      }
      setDeleteSiteCandidate(null);
      showToast(
        lang === 'id'
          ? `"${removedName}" dipindahkan ke Recycle Bin (otomatis terhapus permanen dalam 14 hari).`
          : `"${removedName}" moved to Recycle Bin (auto-purges in 14 days).`
      );
    } finally {
      setDeletingSiteBusy(false);
    }
  };

  const handleScheduleFromEditor = async (
    site: SiteProject,
    title: string,
    content: string,
    isProduct: boolean
  ) => {
    const authHeaders = await getAuthHeaders();
    const res = await fetch('/api/autopost', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({
        siteId: site.id,
        payloadType: isProduct ? 'product_launch' : 'blog_article',
        title,
        body: content,
        scheduledAt: new Date(Date.now() - 30_000).toISOString(),
        recurrence: 'once',
      }),
    });
    const data = (await res.json()) as { job?: AutoPostJob; error?: string };
    if (res.ok && data.job) {
      setJobs((prev) => [data.job!, ...prev]);
      setActiveView('autopost');
      showToast(`"${title}" masuk antrean Auto-Posting.`);
    } else if (data.error) {
      showToast(data.error);
    }
  };

  // Full-screen Tenant Preview mode
  if (activeView === 'preview' && activeSite) {
    return (
      <TenantSiteRenderer
        site={activeSite}
        onExitPreview={() => setActiveView('editor')}
      />
    );
  }

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden flex bg-[#FAFAFA] dark:bg-[#0B0D11] text-slate-900 dark:text-slate-100">
      <Sidebar
        lang={lang}
        theme={theme}
        activeHost={activeHost}
        activeView={activeView}
        serviceFilter={serviceFilter}
        counts={{
          all: sites.length,
          builder: sites.filter((s) => s.service === 'builder').length,
          business: sites.filter((s) => s.service === 'business').length,
          blog: sites.filter((s) => s.service === 'blog').length,
          scheduledJobs: jobs.filter((j) => j.status === 'scheduled').length,
          auditLogs: logs.length,
          mediaAssets: media.length,
          trashedItems: trashedCount,
          abuseReports: abuseReportCount,
        }}
        isOwner={isOwner}
        mobileOpen={mobileMenuOpen}
        desktopHidden={activeView === 'editor' && editorSidebarCollapsed}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onSelectHub={(filter) => {
          setServiceFilter(filter);
          navigateView('hub');
        }}
        onSelectView={(view) => navigateView(view)}
        onOpenCreateSite={(preset) => {
          setCreatePreset(preset);
          setCreatePresetSlug(undefined);
          setCreatePresetRootDomain(undefined);
          setCreateOpen(true);
        }}
        onOpenAuth={() => setAuthOpen(true)}
        onToggleLang={() => setLang((prev) => (prev === 'id' ? 'en' : 'id'))}
        onToggleTheme={toggleTheme}
        isPwaInstalled={pwa.isInstalled}
        onOpenInstallPwa={() => setPwaModalOpen(true)}
      />

      <div className="flex-1 min-w-0 max-w-full flex flex-col min-h-screen overflow-x-hidden pb-[68px] lg:pb-0">
        <TopBar
          lang={lang}
          theme={theme}
          activeHost={activeHost}
          activeView={activeView}
          activeSite={activeSite}
          savingSite={savingSite}
          savingDraft={savingDraft}
          user={user}
          editorSidebarCollapsed={editorSidebarCollapsed}
          canUndo={canUndoActiveSite}
          canRedo={canRedoActiveSite}
          currentVersionNumber={activeSiteCowHistory?.latestVersion ?? 1}
          onUndo={handleUndoActiveSite}
          onRedo={handleRedoActiveSite}
          onOpenVersionHistory={() => {
            if (activeSite) {
              setVersionHistoryOpen(true);
              void fetchSiteCowHistory(activeSite.id);
            }
          }}
          onToggleEditorSidebar={toggleEditorSidebar}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onChangeHost={handleChangeHost}
          onToggleLang={() => setLang((prev) => (prev === 'id' ? 'en' : 'id'))}
          onToggleTheme={toggleTheme}
          onOpenAuth={() => setAuthOpen(true)}
          onBackToHub={() => navigateView('hub', { replace: true })}
          onSaveDraftActiveSite={() => {
            if (activeSite) {
              void handleSaveSite(activeSite, 'draft');
            }
          }}
          onPublishActiveSite={() => {
            if (activeSite) {
              void handleSaveSite(activeSite, 'published');
            }
          }}
          onPreviewActiveSite={() => {
            if (activeSite) {
              navigateView('preview', { siteId: activeSite.id });
            }
          }}
          isPwaInstalled={pwa.isInstalled}
          onOpenInstallPwa={() => setPwaModalOpen(true)}
        />

        {toastMessage && (
          <div
            role="status"
            className="fixed bottom-20 lg:bottom-5 right-4 left-4 sm:left-auto sm:right-5 z-50 px-4 py-2.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium shadow-lg max-w-md"
          >
            {toastMessage}
          </div>
        )}

        <main className="flex-1 flex flex-col min-w-0 overflow-x-hidden">
          {activeView === 'hub' && (
            <WorkspaceHub
              lang={lang}
              activeHost={activeHost}
              serviceFilter={serviceFilter}
              sites={sites}
              incomingTransfers={incomingTransfers}
              scheduledJobCount={jobs.filter((j) => j.status === 'scheduled').length}
              loading={false}
              onChangeFilter={setServiceFilter}
              onOpenCreate={(preset, presetSubdomain) => {
                setCreatePreset(preset);
                setCreatePresetSlug(presetSubdomain?.slug);
                setCreatePresetRootDomain(presetSubdomain?.rootDomain);
                setCreateOpen(true);
              }}
              onOpenEditor={(site) => {
                navigateView('editor', { siteId: site.id });
              }}
              onPreviewSite={(site) => {
                navigateView('preview', { siteId: site.id });
              }}
              onOpenShortlink={(site) =>
                setShortlinkTarget({
                  targetUrl: `https://${site.hostname}`,
                  title: site.name,
                  siteId: site.id,
                  existingShortUrl: site.shortUrl,
                })
              }
              onDeleteSite={requestDeleteSite}
              onResolveIncomingTransfer={async (transfer, decision) => {
                try {
                  const headers = await getAuthHeaders();
                  const res = await fetch(
                    `/api/sites/${encodeURIComponent(transfer.siteId)}/transfer`,
                    {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json', ...headers },
                      credentials: 'same-origin',
                      body: JSON.stringify({
                        action: decision,
                        transferToken: transfer.token,
                        origin:
                          typeof window !== 'undefined'
                            ? window.location.origin
                            : 'https://builder.vz.gay',
                      }),
                    }
                  );
                  const data = (await res.json()) as {
                    site?: SiteProject;
                    auditLogs?: AutoPostLog[];
                    error?: string;
                  };
                  if (!res.ok || !data.site) {
                    showToast(
                      data.error ??
                        (lang === 'id'
                          ? 'Gagal memproses keputusan transfer kepemilikan.'
                          : 'Failed to resolve ownership transfer.')
                    );
                    return;
                  }
                  const resolvedSite = data.site;
                  setSites((prev) => {
                    const exists = prev.some((s) => s.id === resolvedSite.id);
                    const nextSites = exists
                      ? prev.map((s) => (s.id === resolvedSite.id ? resolvedSite : s))
                      : [resolvedSite, ...prev];
                    setIncomingTransfers(
                      listIncomingSiteTransfersForActor(nextSites, activeActorEmail, {
                        includeAllPendingForLocalPreview: isLocalPreviewRuntime,
                      })
                    );
                    return nextSites;
                  });
                  if (Array.isArray(data.auditLogs) && data.auditLogs.length > 0) {
                    setLogs((prev) => appendAuditLogs(prev, data.auditLogs!));
                  }
                  void refreshAccountSitesAndAutoPost();
                  if (decision === 'accept') {
                    void refreshAccountMediaAndTrash();
                    showToast(
                      lang === 'id'
                        ? `Kepemilikan situs ${transfer.siteHostname} resmi diterima oleh ${resolvedSite.ownerEmail}.`
                        : `Ownership of ${transfer.siteHostname} accepted.`
                    );
                  } else {
                    showToast(
                      lang === 'id'
                        ? `Undangan transfer ${transfer.siteHostname} ditolak.`
                        : `Transfer invitation for ${transfer.siteHostname} declined.`
                    );
                  }
                } catch {
                  showToast('Gagal menghubungi server transfer kepemilikan.');
                }
              }}
            />
          )}

          {activeView === 'assets' && (
            <MediaLibraryPanel
              key={`workspace-media-${mediaSessionVersion}`}
              lang={lang}
              mode="workspace"
              media={media}
              sharedWithMe={sharedWithMeMedia}
              storageSummary={storageSummary}
              folders={mediaFolders}
              actorEmail={activeActorEmail}
              mediaSessionVersion={mediaSessionVersion}
              onRetryMediaSession={ensureMediaSessionCookie}
              getAuthHeaders={getAuthHeaders}
              onOpenRecycleBin={() => navigateView('trash')}
              onMediaUploaded={(asset, serverSummary) => {
                mediaSyncEpochRef.current += 1;
                setMedia((prev) => {
                  const next = [asset, ...prev.filter((m) => m.id !== asset.id)];
                  setStorageSummary(serverSummary ?? computeAccountStorageUsage(next));
                  return next;
                });
                void refreshAccountMediaAndTrash();
                showToast(`Aset ${asset.filename} tersimpan di ${asset.folderPath || '/'}.`);
              }}
              onMediaUpdated={(updatedAsset) => {
                mediaSyncEpochRef.current += 1;
                setMedia((prev) =>
                  prev.map((m) => (m.id === updatedAsset.id ? updatedAsset : m))
                );
                showToast(`Pengaturan aset "${updatedAsset.filename}" diperbarui.`);
              }}
              onMediaDeleted={(mediaId) => {
                mediaSyncEpochRef.current += 1;
                setMedia((prev) => {
                  const next = prev.filter((m) => m.id !== mediaId);
                  setStorageSummary(computeAccountStorageUsage(next));
                  return next;
                });
                setTrashedCount((prev) => prev + 1);
                showToast('Aset dipindahkan ke Recycle Bin (14 hari).');
              }}
              onFoldersChanged={(nextFolders) => {
                mediaSyncEpochRef.current += 1;
                setMediaFolders(nextFolders);
              }}
              onFolderDeleted={({ deletedFolderPath, folders: nextFolders, trashedAssetIds }) => {
                mediaSyncEpochRef.current += 1;
                setMediaFolders(nextFolders);
                if (trashedAssetIds.length > 0) {
                  const trashedSet = new Set(trashedAssetIds);
                  setMedia((prev) => {
                    const next = prev.filter((m) => !trashedSet.has(m.id));
                    setStorageSummary(computeAccountStorageUsage(next));
                    return next;
                  });
                  setTrashedCount((prev) => prev + trashedAssetIds.length);
                }
                void refreshAccountMediaAndTrash();
                showToast(
                  trashedAssetIds.length > 0
                    ? `Folder ${deletedFolderPath || ''} dihapus di semua perangkat. ${trashedAssetIds.length} file dipindahkan ke Recycle Bin (14 hari).`
                    : `Folder ${deletedFolderPath || ''} dihapus di semua perangkat.`
                );
              }}
            />
          )}

          {activeView === 'editor' && activeSite && (
            <VisualBuilder
              key={activeSite.id}
              lang={lang}
              site={activeSite}
              controlledStudioTab={editorStudioTab}
              onStudioTabChange={setEditorStudioTab}
              media={media}
              sharedWithMe={sharedWithMeMedia}
              storageSummary={storageSummary}
              folders={mediaFolders}
              actorEmail={activeActorEmail}
              mediaSessionVersion={mediaSessionVersion}
              onRetryMediaSession={ensureMediaSessionCookie}
              getAuthHeaders={getAuthHeaders}
              onCreateCowSnapshot={async (targetSite, summary) => {
                await commitSiteCowSnapshot(targetSite, 'code_updated', summary, false);
                return true;
              }}
              onOpenRecycleBin={() => navigateView('trash')}
              onMediaUploaded={(asset) => {
                mediaSyncEpochRef.current += 1;
                setMedia((prev) => {
                  const next = [asset, ...prev.filter((m) => m.id !== asset.id)];
                  setStorageSummary(computeAccountStorageUsage(next));
                  return next;
                });
                void refreshAccountMediaAndTrash();
              }}
              onMediaUpdated={(updatedAsset) => {
                mediaSyncEpochRef.current += 1;
                setMedia((prev) =>
                  prev.map((m) => (m.id === updatedAsset.id ? updatedAsset : m))
                );
              }}
              onMediaDeleted={(mediaId) => {
                mediaSyncEpochRef.current += 1;
                setMedia((prev) => {
                  const next = prev.filter((m) => m.id !== mediaId);
                  setStorageSummary(computeAccountStorageUsage(next));
                  return next;
                });
                setTrashedCount((prev) => prev + 1);
                showToast('Aset dipindahkan ke Recycle Bin (14 hari).');
              }}
              onFoldersChanged={(nextFolders) => {
                mediaSyncEpochRef.current += 1;
                setMediaFolders(nextFolders);
              }}
              onFolderDeleted={({ deletedFolderPath, folders: nextFolders, trashedAssetIds }) => {
                mediaSyncEpochRef.current += 1;
                setMediaFolders(nextFolders);
                if (trashedAssetIds.length > 0) {
                  const trashedSet = new Set(trashedAssetIds);
                  setMedia((prev) => {
                    const next = prev.filter((m) => !trashedSet.has(m.id));
                    setStorageSummary(computeAccountStorageUsage(next));
                    return next;
                  });
                  setTrashedCount((prev) => prev + trashedAssetIds.length);
                }
                void refreshAccountMediaAndTrash();
                showToast(
                  trashedAssetIds.length > 0
                    ? `Folder ${deletedFolderPath || ''} dihapus di semua perangkat. ${trashedAssetIds.length} file dipindahkan ke Recycle Bin (14 hari).`
                    : `Folder ${deletedFolderPath || ''} dihapus di semua perangkat.`
                );
              }}
              onChangeSite={handleSiteDraftChange}
              onSaveSite={handleSaveSite}
              onSchedulePost={handleScheduleFromEditor}
              onOpenShortlink={(target) => setShortlinkTarget(target)}
              onNotify={showToast}
              isLocalPreviewRuntime={isLocalPreviewRuntime}
              onSiteTransferred={({ site: updatedSite, auditLogs, transferredMediaCount }) => {
                setSites((prev) => {
                  const nextSites = prev.map((s) =>
                    s.id === updatedSite.id ? updatedSite : s
                  );
                  setIncomingTransfers(
                    listIncomingSiteTransfersForActor(nextSites, activeActorEmail, {
                      includeAllPendingForLocalPreview: isLocalPreviewRuntime,
                    })
                  );
                  return nextSites;
                });
                if (Array.isArray(auditLogs) && auditLogs.length > 0) {
                  setLogs((prev) => appendAuditLogs(prev, auditLogs));
                }
                if (transferredMediaCount && transferredMediaCount > 0) {
                  void refreshAccountMediaAndTrash();
                }
              }}
            />
          )}

          {activeView === 'autopost' && (
            <AutoPostView
              lang={lang}
              sites={sites}
              jobs={jobs}
              logs={logs}
              getAuthHeaders={getAuthHeaders}
              onRefreshAll={(payload) => {
                if (payload.sites) setSites(payload.sites);
                setJobs(payload.jobs);
                setLogs(payload.logs);
              }}
            />
          )}

          {activeView === 'audit' && (
            <AuditLogView
              lang={lang}
              logs={logs}
              sites={sites}
              getAuthHeaders={getAuthHeaders}
              onLogsRefreshed={(nextLogs) => setLogs(nextLogs)}
              onOpenSiteEditor={(siteId) => {
                navigateView('editor', { siteId });
              }}
            />
          )}

          {activeView === 'trash' && (
            <RecycleBinView
              lang={lang}
              actorEmail={activeActorEmail}
              getAuthHeaders={getAuthHeaders}
              onSiteRestored={(restoredSite) => {
                setSites((prev) => [
                  restoredSite,
                  ...prev.filter((s) => s.id !== restoredSite.id),
                ]);
              }}
              onMediaRestored={(restoredAsset) => {
                setMedia((prev) => {
                  const next = [
                    restoredAsset,
                    ...prev.filter((m) => m.id !== restoredAsset.id),
                  ];
                  setStorageSummary(computeAccountStorageUsage(next));
                  return next;
                });
                void refreshAccountMediaAndTrash();
              }}
              onTrashCountChanged={setTrashedCount}
              onNotify={showToast}
            />
          )}

          {activeView === 'health' && <ServiceHealthView lang={lang} />}

          {activeView === 'legal' && (
            <LegalCenterView
              lang={lang}
              activeTab={legalTab}
              onChangeTab={setLegalTab}
            />
          )}

          {activeView === 'changelog' && <ChangelogView lang={lang} />}

          {activeView === 'moderation' && (
            <AbuseInboxView
              lang={lang}
              user={user}
              authLoading={authLoading}
              isOwner={isOwner}
              ownerCheckDone={ownerCheckDone}
              auth0Config={auth0Config}
              onOpenAuth={() => setAuthOpen(true)}
              onCountChange={handleAbuseCountChange}
              onNotify={showToast}
            />
          )}
        </main>

        {/* Hide BrandFooter inside full-canvas VisualBuilder so editing space stays maximized */}
        {activeView !== 'editor' && (
          <BrandFooter
            lang={lang}
            onOpenLegal={(tab) => {
              setLegalTab(tab);
              navigateView('legal');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenChangelog={() => {
              navigateView('changelog');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}
      </div>

      <CreateSiteModal
        key={
          createOpen
            ? `open-${createPreset ?? 'all'}-${createPresetSlug ?? ''}-${createPresetRootDomain ?? ''}`
            : 'create-closed'
        }
        isOpen={createOpen}
        lang={lang}
        presetService={createPreset}
        presetSlug={createPresetSlug}
        presetRootDomain={createPresetRootDomain}
        existingHostnames={sites.map((s) => s.hostname)}
        ownerEmail={activeActorEmail}
        getAuthHeaders={getAuthHeaders}
        existingConsent={findValidLegalConsentRecord(
          legalConsents,
          activeActorEmail,
          CURRENT_LEGAL_VERSION
        )}
        onConsentSaved={(record) =>
          setLegalConsents((prev) => upsertLegalConsentRecord(prev, record))
        }
        onCreated={(newSite, availabilityWarning) => {
          setSites((prev) => [newSite, ...prev]);
          setCreateOpen(false);
          navigateView('editor', { siteId: newSite.id });
          void refreshAccountSitesAndAutoPost();
          showToast(
            newSite.status === 'draft'
              ? `Draf situs "${newSite.name}" tersimpan (${newSite.hostname}).`
              : availabilityWarning
                ? `Subdomain https://${newSite.hostname} aktif! (Catatan: probe DNS/HTTP sempat timeout)`
                : `Subdomain https://${newSite.hostname} aktif!`
          );
        }}
        onClose={() => setCreateOpen(false)}
      />

      <ConfirmDialog
        key={deleteSiteCandidate ? `del-site-${deleteSiteCandidate.id}` : 'del-site-closed'}
        isOpen={Boolean(deleteSiteCandidate)}
        tone="warning"
        title={
          lang === 'id'
            ? 'Pindahkan Situs ke Recycle Bin?'
            : 'Move Site to Recycle Bin?'
        }
        description={
          lang === 'id'
            ? `Situs "${deleteSiteCandidate?.name ?? ''}" (${deleteSiteCandidate?.hostname ?? ''}) akan dinonaktifkan dari publik dan disimpan di Recycle Bin selama 14 hari sebelum dihapus permanen. Anda dapat memulihkannya kapan saja selama masa 14 hari.`
            : `Site "${deleteSiteCandidate?.name ?? ''}" (${deleteSiteCandidate?.hostname ?? ''}) will be unpublished and held in the Recycle Bin for 14 days before permanent deletion.`
        }
        confirmLabel={
          lang === 'id' ? 'Ya, Pindahkan ke Recycle Bin' : 'Yes, Move to Recycle Bin'
        }
        cancelLabel={lang === 'id' ? 'Batal' : 'Cancel'}
        busy={deletingSiteBusy}
        onCancel={() => setDeleteSiteCandidate(null)}
        onConfirm={() => void confirmSoftDeleteSite()}
      />

      <FirstLoginConsentModal
        key={user.email ? `sso-consent-${user.email}` : 'sso-consent-anon'}
        isOpen={Boolean(user.isAuthenticated && user.email && firstLoginConsentEmail === user.email)}
        lang={lang}
        email={user.email}
        getAuthHeaders={getAuthHeaders}
        onAccepted={(record) => {
          setLegalConsents((prev) => upsertLegalConsentRecord(prev, record));
          setFirstLoginConsentEmail(null);
          showToast('Persetujuan Syarat & Ketentuan serta Kebijakan Privasi tersimpan.');
        }}
      />

      <Auth0Modal
        isOpen={authOpen}
        lang={lang}
        user={user}
        rawProfile={rawAuth0Profile}
        authLoading={authLoading}
        authBusy={authBusy}
        authError={authError}
        onLogin={() => {
          setAuthBusy(true);
          setAuthError(null);
          void loginWithAuth0(
            { domain: auth0Domain, clientId: auth0ClientId },
            { screenHint: 'login' }
          )
            .then((res) => {
              if (res.mode === 'popup' && res.user) {
                setUser(res.user);
                setRawAuth0Profile(res.rawProfile ?? null);
                setAuthOpen(false);
                showToast(`Masuk sebagai ${res.user.email || res.user.name}`);
              }
            })
            .catch((err: unknown) => {
              setAuthError(
                err instanceof Error
                  ? err.message
                  : 'Gagal memulai login SSO. Pastikan Allowed URLs sudah ditambahkan.'
              );
            })
            .finally(() => {
              setAuthBusy(false);
            });
        }}
        onSignup={() => {
          setAuthBusy(true);
          setAuthError(null);
          void loginWithAuth0(
            { domain: auth0Domain, clientId: auth0ClientId },
            { screenHint: 'signup' }
          )
            .then((res) => {
              if (res.mode === 'popup' && res.user) {
                setUser(res.user);
                setRawAuth0Profile(res.rawProfile ?? null);
                setAuthOpen(false);
                showToast(`Akun aktif: ${res.user.email || res.user.name}`);
              }
            })
            .catch((err: unknown) => {
              setAuthError(
                err instanceof Error
                  ? err.message
                  : 'Gagal memulai pendaftaran SSO. Pastikan Allowed URLs sudah ditambahkan.'
              );
            })
            .finally(() => {
              setAuthBusy(false);
            });
        }}
        onSignOut={() => {
          setAuthBusy(true);
          setAuthError(null);
          clearAuthenticatedWorkspaceState();
          setUser({
            isAuthenticated: false,
            email: '',
            name: '',
            sub: '',
            provider: 'auth0_galbay',
          });
          setRawAuth0Profile(null);
          void fetch('/api/auth/session', {
            method: 'DELETE',
            credentials: 'same-origin',
            cache: 'no-store',
          })
            .catch(() => {})
            .then(() => logoutFromAuth0({ domain: auth0Domain, clientId: auth0ClientId }))
            .then(() => {
              showToast('Sesi SSO telah keluar.');
            })
            .catch((err: unknown) => {
              setAuthError(
                err instanceof Error ? err.message : 'Gagal keluar dari sesi SSO.'
              );
            })
            .finally(() => {
              setAuthBusy(false);
            });
        }}
        onClearError={() => setAuthError(null)}
        onClose={() => setAuthOpen(false)}
      />

      <ShortlinkModal
        key={shortlinkTarget ? `shortlink-${shortlinkTarget.targetUrl}` : 'shortlink-closed'}
        isOpen={Boolean(shortlinkTarget)}
        lang={lang}
        target={shortlinkTarget}
        recentShortlinks={shortlinks}
        getAuthHeaders={getAuthHeaders}
        onCreated={(entry, target) => {
          setShortlinks((prev) => [
            entry,
            ...prev.filter((item) => item.slug !== entry.slug),
          ]);
          if (target.siteId) {
            setSites((prev) =>
              prev.map((site) => {
                if (site.id !== target.siteId) return site;
                if (target.postId) {
                  return {
                    ...site,
                    posts: site.posts.map((p) =>
                      p.id === target.postId ? { ...p, shortUrl: entry.shortUrl } : p
                    ),
                  };
                }
                if (target.productId) {
                  return {
                    ...site,
                    products: site.products.map((p) =>
                      p.id === target.productId ? { ...p, shortUrl: entry.shortUrl } : p
                    ),
                  };
                }
                return { ...site, shortUrl: entry.shortUrl };
              })
            );
          }
          showToast(`Tautan pendek aktif: ${entry.shortUrl}`);
        }}
        onClose={() => setShortlinkTarget(null)}
      />

      {activeSite && (
        <SiteVersionHistoryModal
          isOpen={versionHistoryOpen}
          lang={lang}
          site={activeSite}
          history={activeSiteCowHistory}
          loading={loadingVersionHistory}
          restoring={restoringVersion}
          creatingCheckpoint={creatingCheckpoint}
          onClose={() => setVersionHistoryOpen(false)}
          onFetchVersionPreview={fetchSiteVersionPreview}
          onRestoreVersion={handleRestoreSiteVersion}
          onCreateCheckpoint={handleCreateManualCheckpoint}
        />
      )}

      <PWAInstallModal
        key={pwaModalOpen ? `pwa-open-${activeHost}-${pwa.platform}` : 'pwa-closed'}
        isOpen={pwaModalOpen}
        lang={lang}
        activeHost={activeHost}
        platform={pwa.platform}
        isInstallable={pwa.isInstallable}
        isInstalled={pwa.isInstalled}
        onTriggerNativeInstall={pwa.install}
        onClose={() => setPwaModalOpen(false)}
      />

      <OfflineIndicator lang={lang} />

      <MobileBottomQuickBar
        lang={lang}
        activeView={activeView}
        activeSite={activeSite}
        activeStudioTab={
          editorStudioTab ??
          (activeSite?.service === 'blog'
            ? 'posts'
            : activeSite?.service === 'business'
              ? 'products'
              : 'canvas')
        }
        isPwaInstalled={pwa.isInstalled}
        onSelectHub={() => navigateView('hub')}
        onSelectAssets={() => navigateView('assets')}
        onSelectAutoPost={() => navigateView('autopost')}
        onOpenCreateSite={() => {
          setCreatePreset(serviceFilter === 'all' ? undefined : serviceFilter);
          setCreatePresetSlug(undefined);
          setCreatePresetRootDomain(undefined);
          setCreateOpen(true);
        }}
        onOpenInstallPwa={() => setPwaModalOpen(true)}
        onOpenMobileMenu={() => setMobileMenuOpen(true)}
        onSelectStudioTab={(tab) => setEditorStudioTab(tab)}
        onPreviewActiveSite={() => {
          if (activeSite) {
            navigateView('preview', { siteId: activeSite.id });
          }
        }}
      />
    </div>
  );
}
