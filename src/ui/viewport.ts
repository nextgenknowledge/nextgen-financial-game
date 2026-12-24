/**
 * Keeps the game still on phones. iPhone Safari lets the whole page slide and bounce under your
 * finger, and after the on-screen keyboard closes it often leaves the page scrolled, which pushes
 * the buttons under its toolbars. The page is pinned in CSS (html and body are fixed); this puts
 * it back to the top whenever Safari shifts it anyway, and marks the page as running on iOS
 * and/or from the Home Screen so the layout can allow for Safari's bars.
 */
export function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iP(hone|od|ad)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/** Opened from the Home Screen (full screen, no browser bars). */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function installViewport(): () => void {
  const root = document.documentElement;
  root.classList.toggle('ios', isIOS());
  root.classList.toggle('standalone', isStandalone());
  // While someone is typing, Safari lifts the page so the box clears the keyboard: leave that alone
  const typing = () => {
    const el = document.activeElement;
    return el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !/^(range|checkbox|radio|button|submit|color|file)$/.test(el.type));
  };
  const settle = () => {
    if (typing()) return;
    if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
    if (document.scrollingElement && document.scrollingElement.scrollTop) document.scrollingElement.scrollTop = 0;
  };
  // The keyboard closing (focus leaving a text box) is when Safari most often leaves it scrolled
  const later = () => setTimeout(settle, 60);
  window.addEventListener('scroll', settle, { passive: true });
  window.addEventListener('resize', later);
  window.addEventListener('orientationchange', later);
  window.visualViewport?.addEventListener('resize', later);
  document.addEventListener('focusout', later);
  settle();
  return () => {
    window.removeEventListener('scroll', settle);
    window.removeEventListener('resize', later);
    window.removeEventListener('orientationchange', later);
    window.visualViewport?.removeEventListener('resize', later);
    document.removeEventListener('focusout', later);
  };
}
