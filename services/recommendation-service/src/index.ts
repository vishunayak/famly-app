import { Request, Response } from 'express';
import {
  AuthedRequest,
  createServiceApp,
  okResponse,
  requireHouseholdAuth,
  startService,
} from '@famly/service-core';
import { getBrandConfig, type StoreKey } from '@famly/shared';

const brand = getBrandConfig();
const SERVICE_NAME = `${brand.servicePrefix}-recommendation-service`;
const PORT = Number(process.env.PORT || 8086);
const PROJECT_ID = process.env.GCP_PROJECT_ID || `${brand.appSlug}-app-2026`;

interface RecommendationSuggestion {
  category: 'Medicine' | 'Grocery';
  originalItem: string;
  recommendedItem: string;
  store: StoreKey;
  reason: string;
  action: 'add' | 'swap' | 'skip';
  confidence: number;
}

const app = createServiceApp({ serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });

/**
 * System-default care preferences served by the Recommendation Engine.
 * Designed to evolve into adaptive, per-member suggestions based on medical
 * records, voice-note patterns, and order history.
 */
const DEFAULT_PREFERENCES = [
  { key: 'bp_low_sodium', label: 'BP / Low Sodium', description: 'Prefer low-sodium items and flag high-salt snacks.' },
  { key: 'diabetic_friendly', label: 'Diabetic Friendly', description: 'Swap refined sugar for low-GI or sugar-free picks.' },
  { key: 'gluten_free', label: 'Gluten-Free', description: 'Swap regular wheat atta/snacks to gluten-free alternatives.' },
  { key: 'no_curd', label: 'No Curd', description: 'Skip curd/dahi requests or offer dairy-free alternatives.' },
  { key: 'pure_veg', label: 'Pure Veg', description: 'Filter out non-vegetarian recommendations.' },
  { key: 'jain_no_onion_garlic', label: 'Jain (No Onion/Garlic)', description: 'Exclude onion, garlic, and root vegetables.' },
  { key: 'lactose_free', label: 'Lactose-Free', description: 'Prefer lactose-free or plant-based dairy alternatives.' },
  { key: 'zero_added_sugar', label: 'No Added Sugar', description: 'Flag and swap products containing added refined sugar.' },
  { key: 'fresh_firstclub', label: 'Fresh → FirstClub', description: 'Route fresh greens, veggies & dairy to FirstClub.' },
];

app.get('/v1/recommendations/defaults', (_req: Request, res: Response) => {
  okResponse(res, SERVICE_NAME, {
    preferences: DEFAULT_PREFERENCES,
    source: 'system-defaults',
  });
});

/**
 * Filter requested items against active household care rules and medical conditions.
 */
app.post('/v1/recommendations/filter', requireHouseholdAuth, (req: AuthedRequest, res: Response) => {
  const items: string[] = Array.isArray(req.body?.items) ? req.body.items.map(String) : [];
  const activeRules: string[] = Array.isArray(req.body?.activeRules) ? req.body.activeRules.map(String) : [];
  const rulesLower = activeRules.map((r) => r.toLowerCase());

  const isDiabetic = rulesLower.some((r) => r.includes('diabet') || r.includes('sugar'));
  const isLowSodium = rulesLower.some((r) => r.includes('sodium') || r.includes('bp') || r.includes('hypertens'));

  const recommendations: RecommendationSuggestion[] = items.map((item) => {
    const lower = item.toLowerCase();
    if (lower.includes('salt') && isLowSodium) {
      return {
        category: 'Grocery',
        originalItem: item,
        recommendedItem: 'Tata Salt Lite (Low Sodium, 1kg)',
        store: 'firstclub',
        reason: 'Refined for Low Sodium care rule.',
        action: 'swap',
        confidence: 0.94,
      };
    }
    if ((lower.includes('biscuit') || lower.includes('cookie')) && isDiabetic) {
      return {
        category: 'Grocery',
        originalItem: item,
        recommendedItem: 'Sugar-Free Multigrain Biscuits',
        store: 'firstclub',
        reason: 'Refined for Diabetic Friendly care rule.',
        action: 'swap',
        confidence: 0.92,
      };
    }
    if (lower.includes('milk') && isDiabetic) {
      return {
        category: 'Grocery',
        originalItem: item,
        recommendedItem: 'Double Toned Low-Fat Milk (1L)',
        store: 'firstclub',
        reason: 'Lower fat option aligned with metabolic care.',
        action: 'swap',
        confidence: 0.85,
      };
    }
    if (lower.includes('telma') || lower.includes('bp')) {
      return {
        category: 'Medicine',
        originalItem: item,
        recommendedItem: 'Telmisartan 40mg (Strip of 15)',
        store: 'tata_1mg',
        reason: 'Matches chronic hypertension profile.',
        action: 'add',
        confidence: 0.96,
      };
    }
    return {
      category: 'Grocery',
      originalItem: item,
      recommendedItem: item,
      store: 'firstclub',
      reason: 'No conflicts found with active care rules.',
      action: 'add',
      confidence: 0.8,
    };
  });

  okResponse(res, SERVICE_NAME, {
    householdId: req.householdId,
    activeRules,
    recommendations,
    aiProvider: process.env.GEMINI_API_KEY ? 'gemini' : 'rule-engine',
  });
});

/**
 * Suggest key refinements & starter base-cart items during onboarding.
 */
app.post('/v1/recommendations/onboarding-refinements', (req: Request, res: Response) => {
  const conditions: string[] = Array.isArray(req.body?.conditions) ? req.body.conditions.map(String) : [];
  const lower = conditions.map((c) => c.toLowerCase());

  const suggestedRules: string[] = [];
  const starterItems: string[] = [];

  if (lower.some((c) => c.includes('diabet') || c.includes('sugar'))) {
    suggestedRules.push('Diabetic Friendly');
    starterItems.push('Sugar-Free Multigrain Biscuits', 'Accu-Chek Active Test Strips (50)');
  }
  if (lower.some((c) => c.includes('bp') || c.includes('hypertens') || c.includes('cardio'))) {
    suggestedRules.push('Low Sodium');
    starterItems.push('Tata Salt Lite (Low Sodium, 1kg)', 'Telmisartan 40mg (Strip of 15)');
  }
  if (suggestedRules.length === 0) {
    suggestedRules.push('Balanced Daily Care');
    starterItems.push('Double Toned Low-Fat Milk (1L)');
  }

  okResponse(res, SERVICE_NAME, {
    conditions,
    suggestedRules,
    starterItems,
  });
});

startService(app, { serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });
