import type { TabId, ViewMode } from '../components/HeaderBar';

export const LANDING_HOST = 'easyglyph.fun';
export const APP_HOST = 'app.easyglyph.fun';
export const LANDING_ORIGIN = `https://${LANDING_HOST}`;
export const APP_ORIGIN = `https://${APP_HOST}`;

const VALID_TABS = new Set<TabId>(['pay', 'pos', 'queue', 'receipts']);

function toTab(segment?: string): TabId | null {
  if (!segment) return null;
  const clean = segment.toLowerCase() as TabId;
  return VALID_TABS.has(clean) ? clean : null;
}

export function isAppSubdomainHost(hostname: string): boolean {
  return hostname.toLowerCase() === APP_HOST;
}

export function isLandingDomainHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return lower === LANDING_HOST || lower === `www.${LANDING_HOST}`;
}

export interface ParsedRoute {
  viewMode: ViewMode;
  tab: TabId;
  /** Non-null when an apex/www landing URL points directly at an app route and should redirect online. */
  redirectToAppUrl: string | null;
  /** Optional landing page section ID (e.g. "protocol", "offline-bento", "security"). */
  landingSectionId: string | null;
}

export function buildAppSubdomainUrl(tab: TabId = 'pay'): string {
  return tab === 'pay' ? `${APP_ORIGIN}/` : `${APP_ORIGIN}/#/${tab}`;
}

export function buildLandingDomainUrl(sectionId?: string): string {
  return sectionId ? `${LANDING_ORIGIN}/#${sectionId}` : `${LANDING_ORIGIN}/`;
}

/**
 * Resolves initial or hashchange route for both single-origin deployments (localhost,
 * GitHub Pages, workers.dev) and split-subdomain production (easyglyph.fun <-> app.easyglyph.fun).
 */
export function resolveRoute(loc: {
  hostname: string;
  pathname: string;
  hash: string;
}): ParsedRoute {
  const rawHash = loc.hash.replace(/^#/, '');
  const hashLower = rawHash.toLowerCase();
  const pathParts = loc.pathname
    .replace(/^\/+|\/+$/g, '')
    .toLowerCase()
    .split('/')
    .filter(Boolean);

  // Extract tab from either #/app/<tab>, #/<tab>, /app/<tab>, or /<tab>
  const hashParts = hashLower.replace(/^\/+/, '').split('/').filter(Boolean);
  let hashTab: TabId | null = null;
  let explicitAppRoute = false;

  if (hashParts[0] === 'app') {
    explicitAppRoute = true;
    hashTab = toTab(hashParts[1]) ?? 'pay';
  } else if (hashLower.startsWith('/') && hashParts.length > 0) {
    const maybeTab = toTab(hashParts[0]);
    if (maybeTab) {
      explicitAppRoute = true;
      hashTab = maybeTab;
    }
  }

  let pathTab: TabId | null = null;
  if (pathParts[0] === 'app') {
    explicitAppRoute = true;
    pathTab = toTab(pathParts[1]) ?? 'pay';
  } else if (pathParts.length === 1) {
    const maybeTab = toTab(pathParts[0]);
    if (maybeTab) {
      pathTab = maybeTab;
    }
  }

  // Dedicated app subdomain: always opens directly into the interactive terminal.
  if (isAppSubdomainHost(loc.hostname)) {
    return {
      viewMode: 'app',
      tab: hashTab ?? pathTab ?? 'pay',
      redirectToAppUrl: null,
      landingSectionId: null,
    };
  }

  // Dedicated landing domain (easyglyph.fun / www.easyglyph.fun)
  if (isLandingDomainHost(loc.hostname)) {
    if (explicitAppRoute || pathTab) {
      const targetTab = hashTab ?? pathTab ?? 'pay';
      return {
        viewMode: 'app',
        tab: targetTab,
        redirectToAppUrl: buildAppSubdomainUrl(targetTab),
        landingSectionId: null,
      };
    }
    const sectionId =
      rawHash && !rawHash.startsWith('/') ? rawHash.replace(/^#+/, '') : null;
    return {
      viewMode: 'landing',
      tab: 'pay',
      redirectToAppUrl: null,
      landingSectionId: sectionId,
    };
  }

  // Single-origin fallback (localhost, GitHub Pages /glyph/, workers.dev)
  if (explicitAppRoute) {
    return {
      viewMode: 'app',
      tab: hashTab ?? pathTab ?? 'pay',
      redirectToAppUrl: null,
      landingSectionId: null,
    };
  }

  const sectionId =
    rawHash && !rawHash.startsWith('/') ? rawHash.replace(/^#+/, '') : null;
  return {
    viewMode: 'landing',
    tab: 'pay',
    redirectToAppUrl: null,
    landingSectionId: sectionId,
  };
}
