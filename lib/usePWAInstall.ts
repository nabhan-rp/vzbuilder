'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { detectPwaPlatform, type PwaPlatformKind } from './pwaManifest';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

function subscribeStandalone(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  const media = window.matchMedia('(display-mode: standalone)');
  media.addEventListener?.('change', callback);
  window.addEventListener('appinstalled', callback);
  return () => {
    media.removeEventListener?.('change', callback);
    window.removeEventListener('appinstalled', callback);
  };
}

function getClientStandaloneSnapshot(): boolean {
  if (typeof window === 'undefined') return false;
  const iosStandalone =
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  return window.matchMedia('(display-mode: standalone)').matches || iosStandalone;
}

function getServerStandaloneSnapshot(): boolean {
  return false;
}

function subscribePlatform() {
  return () => {};
}

function getClientPlatformSnapshot(): PwaPlatformKind {
  if (typeof window === 'undefined') return 'chromium_desktop';
  return detectPwaPlatform(
    window.navigator.userAgent,
    window.navigator.maxTouchPoints || 0
  );
}

function getServerPlatformSnapshot(): PwaPlatformKind {
  return 'chromium_desktop';
}

function subscribeOnline(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}

function getClientOnlineSnapshot(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine;
}

function getServerOnlineSnapshot(): boolean {
  return true;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installedOverride, setInstalledOverride] = useState(false);

  const isStandalone = useSyncExternalStore(
    subscribeStandalone,
    getClientStandaloneSnapshot,
    getServerStandaloneSnapshot
  );
  const platform = useSyncExternalStore(
    subscribePlatform,
    getClientPlatformSnapshot,
    getServerPlatformSnapshot
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setInstalledOverride(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .catch(() => {
          // Ignore service worker restrictions inside sandboxed preview iframes
        });
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = useCallback(async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setInstalledOverride(true);
        setDeferredPrompt(null);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, [deferredPrompt]);

  const isInstalled = isStandalone || installedOverride;

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    platform,
    isIOS: platform === 'ios_safari' || platform === 'ipados_safari',
    install,
  };
}

export function useOnlineStatus(): boolean {
  return useSyncExternalStore(
    subscribeOnline,
    getClientOnlineSnapshot,
    getServerOnlineSnapshot
  );
}
