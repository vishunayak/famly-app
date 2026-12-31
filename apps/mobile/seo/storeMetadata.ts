/**
 * Ready-to-use SEO & App Store Optimization (ASO) metadata for FamlyNest.
 * Explicitly captures standard-spelling "FamilyNest" / "Family Nest" queries
 * so word-of-mouth referrals and voice searches always find the app.
 */
export const BRAND_SEO_METADATA = {
  brandName: 'FamlyNest',
  alternateNames: ['FamilyNest', 'Family Nest', 'Famly Nest'] as const,
  tagline: "Your whole family's care, under one nest.",
  trustLine: 'Zero apps for parents · Private, family-only care',

  // Apple App Store (30-char name, 30-char subtitle, 100-char keyword field)
  ios: {
    name: 'FamlyNest: Family Care & Rx',
    subtitle: 'Family Nest for Health & Carts',
    keywords:
      'familynest,family,nest,care,medicine,parents,health,prescription,grocery,emergency,whatsapp,refill',
  },

  // Google Play Store (30-char title, 80-char short description)
  android: {
    title: 'FamlyNest: Family Care & Rx',
    shortDescription:
      'Family Nest for meds, WhatsApp grocery lists, safety checks & Emergency ID.',
    fullDescriptionIntro:
      'FamlyNest (also searched as FamilyNest or Family Nest) brings your family’s care into one calm app — coordinate groceries, prescription refills, food & medicine safety checks, Doctor-Visit Packs, and offline Emergency Medical IDs.',
  },

  // Recommended defensive domains & handles to redirect -> primary
  defensiveDomains: [
    'famlynest.in',
    'famlynest.com',
    'familynest.in',
    'familynest.com',
  ] as const,
  socialHandles: ['@famlynest', '@familynest'] as const,
} as const;
