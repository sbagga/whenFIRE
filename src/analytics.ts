export type AnalyticsParamValue = string | number | boolean | undefined | null;
export type AnalyticsParams = Record<string, AnalyticsParamValue>;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

const VIEW_META: Record<string, { path: string; title: string }> = {
  welcome: {
    path: '/',
    title: 'whenFIRE.fyi — Welcome & Sample Profiles',
  },
  dashboard: {
    path: '/simulator/dashboard',
    title: 'whenFIRE.fyi — Comparison Graphs & Source Drawdown',
  },
  expenses: {
    path: '/simulator/expenses',
    title: 'whenFIRE.fyi — Expenses & Spending Profiles',
  },
  'assets-income': {
    path: '/simulator/assets-income',
    title: 'whenFIRE.fyi — Assets & Income',
  },
};

function sanitizeParams(params?: AnalyticsParams): Record<string, string | number | boolean> {
  const cleaned: Record<string, string | number | boolean> = {};
  if (!params) return cleaned;
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    if (typeof value === 'number' && !Number.isFinite(value)) continue;
    cleaned[key] =
      typeof value === 'string' ? value.slice(0, 100) : value;
  }
  return cleaned;
}

/**
 * Push a GA4 / Google Tag event via gtag('event', ...), falling back to dataLayer
 * so events queued before gtm.js finishes loading are still delivered.
 */
export function trackEvent(eventName: string, params?: AnalyticsParams): void {
  if (typeof window === 'undefined') return;
  try {
    window.dataLayer = window.dataLayer || [];
    const cleaned = sanitizeParams(params);
    if (typeof window.gtag === 'function') {
      window.gtag('event', eventName, cleaned);
    } else {
      window.dataLayer.push(['event', eventName, cleaned]);
    }
  } catch {
    // Analytics must never break app interactions
  }
}

/**
 * Track virtual SPA page_view transitions across Welcome & Simulator tabs.
 */
export function trackPageView(
  viewName: string,
  extra?: AnalyticsParams
): void {
  if (typeof window === 'undefined') return;
  const meta = VIEW_META[viewName] || {
    path: `/${viewName}`,
    title: `whenFIRE.fyi — ${viewName}`,
  };
  trackEvent('page_view', {
    page_path: meta.path,
    page_title: meta.title,
    page_location: `${window.location.origin}${meta.path}`,
    view_name: viewName,
    ...extra,
  });
}

const debounceTimers = new Map<string, ReturnType<typeof setTimeout>>();

/**
 * Debounce high-frequency input edits (ages, balances, expenses, search)
 * so GA4 receives one clean event once the user finishes adjusting a value.
 */
export function trackDebouncedEvent(
  debounceKey: string,
  eventName: string,
  params?: AnalyticsParams,
  delayMs = 900
): void {
  if (typeof window === 'undefined') return;
  const existing = debounceTimers.get(debounceKey);
  if (existing) clearTimeout(existing);
  const timer = setTimeout(() => {
    debounceTimers.delete(debounceKey);
    trackEvent(eventName, params);
  }, delayMs);
  debounceTimers.set(debounceKey, timer);
}

// ---------------------------------------------------------------------------
// Privacy-friendly bucketing helpers (capture analytical bands, not exact PII)
// ---------------------------------------------------------------------------

export function bucketCurrency(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '$0';
  if (amount < 50_000) return '<$50k';
  if (amount < 150_000) return '$50k-$150k';
  if (amount < 300_000) return '$150k-$300k';
  if (amount < 500_000) return '$300k-$500k';
  if (amount < 1_000_000) return '$500k-$1M';
  if (amount < 2_500_000) return '$1M-$2.5M';
  if (amount < 5_000_000) return '$2.5M-$5M';
  if (amount < 10_000_000) return '$5M-$10M';
  return '$10M+';
}

export function bucketMonthlyExpense(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '$0';
  if (amount < 250) return '<$250';
  if (amount < 1_000) return '$250-$1k';
  if (amount < 2_500) return '$1k-$2.5k';
  if (amount < 5_000) return '$2.5k-$5k';
  if (amount < 10_000) return '$5k-$10k';
  return '$10k+';
}

export function bucketAge(age: number | null | undefined): string {
  if (age === null || age === undefined || !Number.isFinite(age)) return 'none';
  if (age < 25) return '<25';
  if (age < 35) return '25-34';
  if (age < 45) return '35-44';
  if (age < 55) return '45-54';
  if (age < 65) return '55-64';
  if (age < 75) return '65-74';
  return '75+';
}

export function bucketRate(rate: number): string {
  if (!Number.isFinite(rate)) return 'unknown';
  if (rate <= 0) return '<=0%';
  if (rate < 2.5) return '0-2.5%';
  if (rate < 3.5) return '2.5-3.5%';
  if (rate < 4.5) return '3.5-4.5%';
  if (rate < 6.0) return '4.5-6%';
  if (rate < 8.5) return '6-8.5%';
  return '8.5%+';
}

const STANDARD_CATEGORIES = new Set([
  'Housing',
  'Utilities',
  'Subscriptions',
  'Electronics',
  'Food',
  'Transportation',
  'Health',
  'Kids',
  'Travel',
  'Lifestyle',
  'Shopping',
  'Misc',
  'Milestones',
  'Uncategorized',
]);

/**
 * Only forward recognized standard category names; bucket user-invented labels as 'custom'.
 */
export function sanitizeCategory(category: string | undefined): string {
  if (!category) return 'Uncategorized';
  return STANDARD_CATEGORIES.has(category) ? category : 'custom';
}

const STANDARD_PROFILE_NAMES = new Set([
  'frugal',
  'moderate',
  'fatfire',
]);

export function sanitizeProfileLabel(profileName: string | undefined): string {
  if (!profileName) return 'custom';
  const normalized = profileName.trim().toLowerCase();
  return STANDARD_PROFILE_NAMES.has(normalized) ? normalized : 'custom';
}

let globalListenersInitialized = false;

/**
 * Install lightweight global engagement milestones and runtime error tracking.
 */
export function initGlobalAnalytics(): void {
  if (typeof window === 'undefined' || globalListenersInitialized) return;
  globalListenersInitialized = true;

  // 1. Active session engagement milestones (only counts visible time)
  const milestonesSec = [30, 120, 300, 600];
  let activeSeconds = 0;
  let nextIdx = 0;

  const intervalId = window.setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    activeSeconds += 5;
    if (nextIdx < milestonesSec.length && activeSeconds >= milestonesSec[nextIdx]) {
      const milestone = milestonesSec[nextIdx];
      nextIdx += 1;
      trackEvent('session_engagement_milestone', {
        milestone_seconds: milestone,
      });
      if (nextIdx >= milestonesSec.length) {
        window.clearInterval(intervalId);
      }
    }
  }, 5000);

  // 2. Uncaught runtime errors & unhandled promise rejections
  window.addEventListener('error', (event) => {
    trackEvent('app_error', {
      error_type: 'window_error',
      error_message: String(event.message || 'unknown').slice(0, 80),
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason =
      event.reason instanceof Error
        ? event.reason.message
        : String(event.reason || 'unknown');
    trackEvent('app_error', {
      error_type: 'unhandled_rejection',
      error_message: reason.slice(0, 80),
    });
  });
}
