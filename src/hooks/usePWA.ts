import { useEffect, useState, useCallback } from 'react';
import { requestGlobalSyncRetry } from '../lib/sync';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function usePWA() {
  const [installPromptEvent, setInstallPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isInstallable, setIsInstallable] = useState(false);

  useEffect(() => {
    const checkInstalled = () => {
      const standalone = window.matchMedia('(display-mode: standalone)').matches;
      const iosStandalone = (window.navigator as any).standalone === true;
      setIsInstalled(standalone || iosStandalone);
    };
    checkInstalled();

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPromptEvent(e as BeforeInstallPromptEvent);
      setIsInstallable(true);
    };
    const onAppInstalled = () => {
      setIsInstalled(true);
      setIsInstallable(false);
      setInstallPromptEvent(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);

    if (import.meta.env.DEV) {
      if ('serviceWorker' in navigator) {
        const hadController = Boolean(navigator.serviceWorker.controller);
        void navigator.serviceWorker
          .getRegistrations()
          .then(async (regs) => {
            const results = await Promise.all(regs.map((reg) => reg.unregister()));
            if ('caches' in window) {
              const keys = await caches.keys();
              await Promise.all(keys.map((key) => caches.delete(key)));
            }
            if (hadController && results.some(Boolean)) {
              const reloadKey = 'stryven-dev-sw-purged';
              try {
                if (!window.sessionStorage.getItem(reloadKey)) {
                  window.sessionStorage.setItem(reloadKey, '1');
                  window.location.reload();
                }
              } catch {
                window.location.reload();
              }
            }
          })
          .catch(() => undefined);
      }
      return () => {
        window.removeEventListener('beforeinstallprompt', onBeforeInstall);
        window.removeEventListener('appinstalled', onAppInstalled);
      };
    }

    let cancelled = false;
    let visibilityListener: (() => void) | null = null;
    let refreshing = false;
    const onControllerChange = () => {
      if (refreshing || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
      refreshing = true;
      window.location.reload();
    };
    const onSwMessage = (event: MessageEvent) => {
      if (event.data?.type === 'STRYVEN_BACKGROUND_SYNC') {
        requestGlobalSyncRetry();
      }
      if (event.data?.type === 'STRYVEN_SW_UPDATE_FAILED') {
        console.warn('[PWA] Offline update skipped; keeping previous verified cache:', event.data.reason ?? 'unknown');
      }
    };
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', onSwMessage);
    }
    const register = () => {
      if (cancelled || !('serviceWorker' in navigator)) return;
      const hadController = Boolean(navigator.serviceWorker.controller);
      if (hadController) {
        navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
      }
      navigator.serviceWorker
        .register('/sw.js', { updateViaCache: 'none' })
        .then((reg) => {
          void reg.update().catch(() => undefined);
          const activateWaiting = () => {
            if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
            if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          };
          activateWaiting();
          reg.addEventListener('updatefound', () => {
            const newWorker = reg.installing;
            if (!newWorker) return;
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed') activateWaiting();
            });
          });
          visibilityListener = () => {
            if (document.visibilityState === 'visible') {
              void reg.update().catch(() => undefined);
            }
          };
          document.addEventListener('visibilitychange', visibilityListener);
        })
        .catch((err) => console.warn('[PWA] SW registration failed:', err));
    };

    const hasController = 'serviceWorker' in navigator && Boolean(navigator.serviceWorker.controller);
    const idle = (window as Window & { requestIdleCallback?: (cb: () => void, options?: { timeout: number }) => number }).requestIdleCallback;
    let idleId: number | undefined;
    let timeoutId: number | undefined;
    if (hasController) {
      register();
    } else if (idle) {
      idleId = idle(register, { timeout: 2500 });
    } else {
      timeoutId = window.setTimeout(register, 1200);
    }

    return () => {
      cancelled = true;
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
      if (visibilityListener) document.removeEventListener('visibilitychange', visibilityListener);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', onSwMessage);
      }
      if (idleId !== undefined && (window as Window & { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback) {
        (window as Window & { cancelIdleCallback: (id: number) => void }).cancelIdleCallback(idleId);
      }
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!installPromptEvent) return false;
    try {
      await installPromptEvent.prompt();
      const choice = await installPromptEvent.userChoice;
      setInstallPromptEvent(null);
      setIsInstallable(false);
      return choice.outcome === 'accepted';
    } catch {
      return false;
    }
  }, [installPromptEvent]);

  return { isInstalled, isInstallable, promptInstall };
}
