import { Request, Response } from 'express';
import {
  AuthedRequest,
  createDatabaseAdapter,
  createServiceApp,
  okResponse,
  requireHouseholdAuth,
  startService,
} from '@famly/service-core';
import { getBrandConfig, type PantryGuardrail, type StoreKey } from '@famly/shared';

const brand = getBrandConfig();
const SERVICE_NAME = `${brand.servicePrefix}-recommendation-service`;
const PORT = Number(process.env.PORT || 8086);
const PROJECT_ID = process.env.GCP_PROJECT_ID || `${brand.appSlug}-app-2026`;

interface DefaultPreference {
  id: string;
  key: string;
  label: string;
  description: string;
}

interface RecommendationSuggestion {
  category: 'Medicine' | 'Grocery';
  originalItem: string;
  recommendedItem: string;
  store: StoreKey;
  reason: string;
  action: 'add' | 'swap' | 'skip';
  confidence: number;
}

const prefDb = createDatabaseAdapter<DefaultPreference>();
const guardrailDb = createDatabaseAdapter<PantryGuardrail>();
const guardrailCol = (householdId: string) => `households/${householdId}/pantry_guardrails`;

const app = createServiceApp({ serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });

app.get('/v1/recommendations/defaults', async (_req: Request, res: Response) => {
  const preferences = await prefDb.list('default_preferences');
  okResponse(res, SERVICE_NAME, {
    preferences,
    source: 'database',
  });
});

app.get('/v1/recommendations/pantry-guardrails', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const all = await guardrailDb.list(guardrailCol(householdId));
  const guardrails = all.filter((g) => !g.dismissed);
  okResponse(res, SERVICE_NAME, { householdId, guardrails });
});

app.post('/v1/recommendations/pantry-guardrails/:id/dismiss', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const col = guardrailCol(householdId);
  const existing = await guardrailDb.getById(col, String(req.params.id));
  if (!existing) {
    res.status(404).json({ ok: false, service: SERVICE_NAME, error: 'Guardrail not found' });
    return;
  }
  const updated: PantryGuardrail = { ...existing, dismissed: true };
  await guardrailDb.put(col, updated);
  okResponse(res, SERVICE_NAME, updated);
});

app.post('/v1/recommendations/filter', requireHouseholdAuth, (req: AuthedRequest, res: Response) => {
  const items: string[] = Array.isArray(req.body?.items) ? req.body.items.map(String) : [];
  const activeRules: string[] = Array.isArray(req.body?.activeRules) ? req.body.activeRules.map(String) : [];
  const rulesLower = activeRules.map((r) => r.toLowerCase());

  const isDiabetic = rulesLower.some((r) => r.includes('diabet') || r.includes('sugar'));
  const isLowSodium = rulesLower.some((r) => r.includes('sodium') || r.includes('bp') || r.includes('hypertens'));

  const recommendations: RecommendationSuggestion[] = items.map((item) => {
    const lower = item.toLowerCase();
    if (lower.includes('salt') && isLowSodium) {
      return { category: 'Grocery', originalItem: item, recommendedItem: 'Tata Salt Lite (Low Sodium, 1kg)', store: 'firstclub', reason: 'Refined for Low Sodium care rule.', action: 'swap', confidence: 0.94 };
    }
    if ((lower.includes('biscuit') || lower.includes('cookie')) && isDiabetic) {
      return { category: 'Grocery', originalItem: item, recommendedItem: 'Sugar-Free Multigrain Biscuits', store: 'firstclub', reason: 'Refined for Diabetic Friendly care rule.', action: 'swap', confidence: 0.92 };
    }
    if (lower.includes('milk') && isDiabetic) {
      return { category: 'Grocery', originalItem: item, recommendedItem: 'Double Toned Low-Fat Milk (1L)', store: 'firstclub', reason: 'Lower fat option aligned with metabolic care.', action: 'swap', confidence: 0.85 };
    }
    if (lower.includes('telma') || lower.includes('bp')) {
      return { category: 'Medicine', originalItem: item, recommendedItem: 'Telma 40 Tablet', store: 'tata_1mg', reason: 'Matches chronic hypertension profile.', action: 'add', confidence: 0.96 };
    }
    return { category: 'Grocery', originalItem: item, recommendedItem: item, store: 'firstclub', reason: 'No conflicts found with active care rules.', action: 'add', confidence: 0.8 };
  });

  okResponse(res, SERVICE_NAME, {
    householdId: req.householdId,
    activeRules,
    recommendations,
    aiProvider: process.env.GEMINI_API_KEY ? 'gemini' : 'rule-engine',
  });
});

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
    starterItems.push('Tata Salt Lite (Low Sodium, 1kg)', 'Telma 40 Tablet');
  }
  if (suggestedRules.length === 0) {
    suggestedRules.push('Balanced Daily Care');
    starterItems.push('Double Toned Low-Fat Milk (1L)');
  }

  okResponse(res, SERVICE_NAME, { conditions, suggestedRules, starterItems });
});

startService(app, { serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });
