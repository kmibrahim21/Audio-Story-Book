declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

function canTrackAnalytics(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const pathname = window.location.pathname || '';
    const hash = (window.location.hash || '').toLowerCase();
    if (pathname.startsWith('/admin') || hash.startsWith('#/manage-puthighor')) {
      return false;
    }
    return typeof window.gtag === 'function';
  } catch {
    return false;
  }
}

function sendGtagEvent(eventName: string, params: Record<string, string | number>): void {
  if (!canTrackAnalytics()) return;
  try {
    window.gtag?.('event', eventName, params);
  } catch {
    // Analytics must never interrupt reading or audio playback.
  }
}

export function trackBookOpened(storyTitle: string, storyId: string): void {
  sendGtagEvent('open_book', {
    book_title: storyTitle,
    book_id: storyId,
  });
  sendGtagEvent('page_view', {
    page_title: `${storyTitle} — পুঁথিঘর`,
    page_path: `/book/${encodeURIComponent(storyId)}`,
  });
}

export function trackPorboViewed(
  storyTitle: string,
  storyId: string,
  porboNumber: number,
  porboTitle: string,
  porboId: string
): void {
  sendGtagEvent('page_view', {
    page_title: `${storyTitle} — পর্ব ${porboNumber}: ${porboTitle}`,
    page_path: `/book/${encodeURIComponent(storyId)}/${encodeURIComponent(porboId)}`,
  });
}

export function trackPorboAudioStarted(
  storyTitle: string,
  porboNumber: number,
  porboTitle: string
): void {
  sendGtagEvent('play_porbo_audio', {
    book_title: storyTitle,
    porbo_number: porboNumber,
    porbo_title: porboTitle,
  });
}

export function trackPorboCompleted(
  storyTitle: string,
  porboNumber: number,
  porboTitle: string
): void {
  sendGtagEvent('complete_porbo', {
    book_title: storyTitle,
    porbo_number: porboNumber,
    porbo_title: porboTitle,
  });
}
