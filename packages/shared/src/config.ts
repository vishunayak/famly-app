/**
 * Single source of truth for display branding.
 * To rebrand the entire mobile app, web share links, and microservices,
 * update these defaults (or set APP_NAME / EXPO_PUBLIC_APP_NAME env vars).
 */
export const DEFAULT_BRAND_CONFIG = {
  appName: 'FamlyNest',
  wordmarkLeading: 'Famly',
  wordmarkAccent: 'Nest',
  appSlug: 'famlynest',
  servicePrefix: 'care',
  webOrigin: 'https://famlynest.app',
  defaultProjectId: 'care-app-2026',
  tagline: 'One calm app for the family coordinator.',
  engines: {
    brainName: 'CareGraph 360',
    brainSubtitle: 'Data-Backed Household Info Engine',
    costName: 'SplitSense',
    pillName: 'SaltSense',
    agentName: 'LiveScout',
    flywheelName: 'Adaptive Care Loop',
  },
} as const;

export interface EngineBranding {
  brainName: string;
  brainSubtitle: string;
  costName: string;
  pillName: string;
  agentName: string;
  flywheelName: string;
}

export interface BrandConfig {
  appName: string;
  wordmarkLeading: string;
  wordmarkAccent: string;
  appSlug: string;
  servicePrefix: string;
  webOrigin: string;
  projectId: string;
  tagline: string;
  engines: EngineBranding;
}

export function getBrandConfig(): BrandConfig {
  const env =
    typeof process !== 'undefined' && process.env
      ? process.env
      : ({} as Record<string, string | undefined>);

  const appName =
    env.APP_NAME || env.EXPO_PUBLIC_APP_NAME || DEFAULT_BRAND_CONFIG.appName;
  const wordmarkLeading =
    env.APP_WORDMARK_LEADING ||
    env.EXPO_PUBLIC_WORDMARK_LEADING ||
    (appName === DEFAULT_BRAND_CONFIG.appName
      ? DEFAULT_BRAND_CONFIG.wordmarkLeading
      : appName);
  const wordmarkAccent =
    env.APP_WORDMARK_ACCENT ??
    env.EXPO_PUBLIC_WORDMARK_ACCENT ??
    (appName === DEFAULT_BRAND_CONFIG.appName
      ? DEFAULT_BRAND_CONFIG.wordmarkAccent
      : '');
  const appSlug =
    env.APP_SLUG || env.EXPO_PUBLIC_APP_SLUG || DEFAULT_BRAND_CONFIG.appSlug;

  return {
    appName,
    wordmarkLeading,
    wordmarkAccent,
    appSlug,
    servicePrefix: env.SERVICE_PREFIX || DEFAULT_BRAND_CONFIG.servicePrefix,
    webOrigin:
      env.APP_WEB_ORIGIN ||
      env.EXPO_PUBLIC_WEB_ORIGIN ||
      DEFAULT_BRAND_CONFIG.webOrigin,
    projectId: env.GCP_PROJECT_ID || DEFAULT_BRAND_CONFIG.defaultProjectId,
    tagline: env.APP_TAGLINE || DEFAULT_BRAND_CONFIG.tagline,
    engines: { ...DEFAULT_BRAND_CONFIG.engines },
  };
}
