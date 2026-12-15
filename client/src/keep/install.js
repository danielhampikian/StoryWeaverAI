// "Keep it on your home screen": a contextual install hint, shown only on a phone, only after the
// reader has played a few turns (never on first load), only if not already installed, and never
// again once dismissed. Chrome/Edge/Android fire `beforeinstallprompt`, which we hold on to and
// replay when the reader taps Install. iOS Safari has no install API, so it gets short
// Share -> Add to Home Screen instructions instead. Desktop readers never see it.
import { useCallback, useEffect, useState } from 'react';

export const INSTALL_DISMISSED_KEY = 'sw.installDismissed';
export const INSTALL_AFTER_PASSAGES = 3;

// The public, optional feedback thread. No query string: nothing from the story is ever attached.
export const FEEDBACK_URL = 'https://github.com/danielhampikian/StoryWeaverAI/issues/6';

export const isStandalone = (win = window) => Boolean(
  win.matchMedia?.('(display-mode: standalone)').matches || win.navigator?.standalone
);
export const isPhone = (win = window) => Boolean(win.matchMedia?.('(pointer: coarse)').matches) && (win.innerWidth || 0) < 820;
export const isIos = (nav = window.navigator) => /iphone|ipad|ipod/i.test(nav?.userAgent || '') ||
  (nav?.platform === 'MacIntel' && nav?.maxTouchPoints > 1);

const dismissedBefore = (storage) => {
  try {
    return storage?.getItem(INSTALL_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
};

// Whether to offer the hint at all, given where the reader is
export const shouldOfferInstall = ({ passages, standalone, phone, dismissed, canPrompt, ios }) =>
  passages >= INSTALL_AFTER_PASSAGES && phone && !standalone && !dismissed && (canPrompt || ios);

export function useInstallHint(passages, { win = typeof window === 'undefined' ? undefined : window } = {}) {
  const storage = (() => {
    try {
      return win?.localStorage;
    } catch {
      return null;
    }
  })();
  const [deferred, setDeferred] = useState(null);
  const [dismissed, setDismissed] = useState(() => dismissedBefore(storage));
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    if (!win) return undefined;
    const hold = (event) => {
      event.preventDefault(); // keep the browser's own mini-infobar away; we ask at a better moment
      setDeferred(event);
    };
    const done = () => setInstalled(true);
    win.addEventListener('beforeinstallprompt', hold);
    win.addEventListener('appinstalled', done);
    return () => {
      win.removeEventListener('beforeinstallprompt', hold);
      win.removeEventListener('appinstalled', done);
    };
  }, [win]);

  const dismiss = useCallback(() => {
    setDismissed(true);
    try {
      storage?.setItem(INSTALL_DISMISSED_KEY, '1');
    } catch {
      // storage blocked: it simply stays dismissed for this visit
    }
  }, [storage]);

  const install = useCallback(async () => {
    if (!deferred) return;
    deferred.prompt();
    try {
      const choice = await deferred.userChoice;
      if (choice?.outcome === 'accepted') setInstalled(true);
    } catch {
      // the browser withdrew the prompt; nothing to do
    }
    setDeferred(null);
    dismiss();
  }, [deferred, dismiss]);

  const ios = win ? isIos(win.navigator) : false;
  const show = Boolean(win) && !installed && shouldOfferInstall({
    passages,
    standalone: isStandalone(win),
    phone: isPhone(win),
    dismissed,
    canPrompt: Boolean(deferred),
    ios
  });

  return { show, canPrompt: Boolean(deferred), ios, install, dismiss };
}
