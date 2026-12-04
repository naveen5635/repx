import { useEffect, useState } from 'react';
import { isIOS, isStandalone } from './backup';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

declare global {
  interface Window {
    __deferredInstallPrompt?: BeforeInstallPromptEvent | null;
  }
}

/** Must run before React mounts so the early `beforeinstallprompt` event is not missed. */
export function captureInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    window.__deferredInstallPrompt = e as BeforeInstallPromptEvent;
    window.dispatchEvent(new Event('installpromptready'));
  });
  window.addEventListener('appinstalled', () => {
    window.__deferredInstallPrompt = null;
    window.dispatchEvent(new Event('installpromptready'));
  });
}

export interface InstallState {
  installed: boolean;
  /** Android / desktop Chromium: the native install prompt is available. */
  canPrompt: boolean;
  /** iPhone / iPad: installation is manual via Share → Add to Home Screen. */
  needsIosGuide: boolean;
  promptInstall: () => Promise<boolean>;
}

export function useInstall(): InstallState {
  const [deferred, setDeferred] = useState(() => window.__deferredInstallPrompt ?? null);
  const [installed, setInstalled] = useState(isStandalone);

  useEffect(() => {
    const sync = () => {
      setDeferred(window.__deferredInstallPrompt ?? null);
      setInstalled(isStandalone());
    };
    const onInstalled = () => setInstalled(true);
    window.addEventListener('installpromptready', sync);
    window.addEventListener('appinstalled', onInstalled);
    const mq = window.matchMedia?.('(display-mode: standalone)');
    mq?.addEventListener?.('change', sync);
    return () => {
      window.removeEventListener('installpromptready', sync);
      window.removeEventListener('appinstalled', onInstalled);
      mq?.removeEventListener?.('change', sync);
    };
  }, []);

  return {
    installed,
    canPrompt: !installed && !!deferred,
    needsIosGuide: !installed && isIOS(),
    promptInstall: async () => {
      const ev = window.__deferredInstallPrompt;
      if (!ev) return false;
      await ev.prompt();
      const { outcome } = await ev.userChoice;
      window.__deferredInstallPrompt = null;
      setDeferred(null);
      return outcome === 'accepted';
    },
  };
}
