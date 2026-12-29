export const DEFAULT_BRAND_CONFIG = {
  appName: 'FamlyNest',
  appSlug: 'famlynest',
  servicePrefix: 'famly',
  tagline: 'One calm app for the family coordinator.',
} as const;

export function getBrandConfig() {
  const env = (typeof process !== 'undefined' && process.env) ? process.env : ({} as Record<string, string | undefined>);
  return {
    appName: env.APP_NAME || env.EXPO_PUBLIC_APP_NAME || DEFAULT_BRAND_CONFIG.appName,
    appSlug: env.APP_SLUG || env.EXPO_PUBLIC_APP_SLUG || DEFAULT_BRAND_CONFIG.appSlug,
    servicePrefix: env.SERVICE_PREFIX || DEFAULT_BRAND_CONFIG.servicePrefix,
    tagline: env.APP_TAGLINE || DEFAULT_BRAND_CONFIG.tagline,
  };
}
