import { APP_CONFIG } from '../services/apiClient';

/**
 * Dynamic SEO & App Store Optimization (ASO) metadata derived from APP_CONFIG.
 * Changing the brand in packages/shared/src/config.ts updates all metadata here automatically.
 */
const BRAND = APP_CONFIG.appName;
const SLUG = APP_CONFIG.appSlug;

export const BRAND_SEO_METADATA = {
  brandName: BRAND,
  alternateNames: [BRAND, 'Family Care Hub'] as const,
  tagline: "Your whole family's care, under one roof.",
  trustLine: 'Zero apps for parents · Private, family-only care',

  ios: {
    name: `${BRAND}: Family Care & Rx`,
    subtitle: 'Family Care for Health & Carts',
    keywords: `${SLUG},family,care,medicine,parents,health,prescription,grocery,emergency,whatsapp,refill`,
  },

  android: {
    title: `${BRAND}: Family Care & Rx`,
    shortDescription:
      'Family hub for meds, WhatsApp grocery lists, care checks & Emergency ID.',
    fullDescriptionIntro: `${BRAND} brings your family’s care into one calm app — coordinate groceries, prescription refills, food & medicine info checks, Doctor-Visit Packs, and offline Emergency Medical IDs.`,
  },

  defensiveDomains: [`${SLUG}.in`, `${SLUG}.com`] as const,
  socialHandles: [`@${SLUG}`] as const,
} as const;
