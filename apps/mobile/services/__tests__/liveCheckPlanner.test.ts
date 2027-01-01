import test from 'node:test';
import assert from 'node:assert/strict';
import type { CatalogPlatformResult, CatalogSearchResult } from '../catalogApi';
import { buildLiveCheckPlan } from '../liveCheckPlanner';

const makePr = (overrides: Partial<CatalogPlatformResult>): CatalogPlatformResult => ({
  platform: 'tata1mg',
  status: 'ok',
  circuitState: 'closed',
  storeUrl: null,
  fallbackSearchUrl: 'https://www.1mg.com',
  lastSeenPrice: null,
  mrpPrice: null,
  inStock: null,
  etaLabel: null,
  lastSyncedAt: null,
  isStale: false,
  ageHours: null,
  ...overrides,
});

const makeSearch = (results: CatalogSearchResult['results'], pincode = '576107'): CatalogSearchResult => ({
  request: {
    rawQuery: 'test',
    pincode,
    pincodeCluster: 'udupi-cluster',
    inCoverage: true,
    householdRules: [],
    activeConditions: [],
    adapterMode: 'mock',
  },
  results,
  summary: {
    totalIntents: results.length,
    catalogHits: results.length,
    catalogMisses: 0,
    degradedPlatforms: [],
    staleOffers: 0,
    outOfCoverage: false,
    totalLatencyMs: 0,
  },
  source: 'backend',
});

test('buildLiveCheckPlan routes medicines to Tata 1mg first, groceries to Amazon Now, and tracks skipped stores', () => {
  const res = makeSearch([
    {
      intent: { raw: 'spinach', type: 'grocery', canonicalQuery: 'Fresh Spinach (Palak)', qty: '1 kg' },
      matched: true,
      catalogItem: { id: 'g1', canonicalName: 'Fresh Spinach (Palak)', category: 'grocery', saltComposition: null, packSize: '500g', dietaryTags: [] },
      smartSwapSuggestion: null,
      dietaryFlags: [],
      platformResults: [
        makePr({ platform: 'amazon_now', status: 'ok' }),
        makePr({ platform: 'zepto', status: 'not_serviceable' }),
      ],
      fallbackSearchUrls: {},
      needsDiscovery: false,
    },
    {
      intent: { raw: 'telma', type: 'medicine', canonicalQuery: 'Telma 40', qty: '1' },
      matched: true,
      catalogItem: { id: 'm1', canonicalName: 'Telma 40', category: 'medicine', saltComposition: 'Telmisartan 40mg', packSize: 'Strip of 30', dietaryTags: [] },
      smartSwapSuggestion: null,
      dietaryFlags: [],
      platformResults: [
        makePr({
          platform: 'tata1mg',
          status: 'ok',
          historySummary: { samples: 6, avgPrice: 472, minPrice: 460, inStockRate: 1, lastVerifiedAt: '2026-12-28T00:00:00Z' },
        }),
        makePr({ platform: 'amazon_pharmacy', status: 'ok' }),
      ],
      fallbackSearchUrls: {},
      needsDiscovery: false,
    },
  ]);

  const plan = buildLiveCheckPlan(res);
  // Tata 1mg ordered before Amazon Now even though grocery appeared first
  assert.equal(plan.tasks.length, 2);
  assert.equal(plan.tasks[0].platform, 'tata1mg');
  assert.equal(plan.tasks[1].platform, 'amazon_now');
  assert.equal(plan.tasks[1].query, 'Fresh Spinach');
  assert.equal(plan.skippedStores.length, 1);
  assert.equal(plan.skippedStores[0].platform, 'zepto');

  const tataRec = plan.recommendedStores.find((s) => s.platform === 'tata1mg');
  assert.equal(tataRec?.evidenceNote, 'Avg price ₹472 · 6 previous checks');
});

test('buildLiveCheckPlan falls back to Amazon Pharmacy when Tata 1mg is not serviceable and hides single avg price for multi-item stores', () => {
  const res = makeSearch([
    {
      intent: { raw: 'telma', type: 'medicine', canonicalQuery: 'Telma 40', qty: '1' },
      matched: true,
      catalogItem: { id: 'm1', canonicalName: 'Telma 40', category: 'medicine', saltComposition: null, packSize: 'Strip of 30', dietaryTags: [] },
      smartSwapSuggestion: null,
      dietaryFlags: [],
      platformResults: [
        makePr({ platform: 'tata1mg', status: 'not_serviceable' }),
        makePr({
          platform: 'amazon_pharmacy',
          status: 'ok',
          historySummary: { samples: 3, avgPrice: 465, minPrice: 455, inStockRate: 1, lastVerifiedAt: '2026-12-28T00:00:00Z' },
        }),
      ],
      fallbackSearchUrls: {},
      needsDiscovery: false,
    },
    {
      intent: { raw: 'eco', type: 'medicine', canonicalQuery: 'Ecosprin 75', qty: '1' },
      matched: true,
      catalogItem: { id: 'm2', canonicalName: 'Ecosprin 75', category: 'medicine', saltComposition: null, packSize: 'Strip of 14', dietaryTags: [] },
      smartSwapSuggestion: null,
      dietaryFlags: [],
      platformResults: [
        makePr({ platform: 'tata1mg', status: 'not_serviceable' }),
        makePr({
          platform: 'amazon_pharmacy',
          status: 'ok',
          historySummary: { samples: 2, avgPrice: 6, minPrice: 6, inStockRate: 1, lastVerifiedAt: '2026-12-28T00:00:00Z' },
        }),
      ],
      fallbackSearchUrls: {},
      needsDiscovery: false,
    },
  ]);

  const plan = buildLiveCheckPlan(res);
  assert.ok(plan.tasks.every((t) => t.platform === 'amazon_pharmacy'));
  const amazonRec = plan.recommendedStores.find((s) => s.platform === 'amazon_pharmacy');
  assert.equal(amazonRec?.evidenceNote, '5 previous checks');
  assert.ok(plan.skippedStores.some((s) => s.platform === 'tata1mg'));
});

test('buildLiveCheckPlan falls back to Blinkit/Zepto/FirstClub when Amazon Now is not serviceable', () => {
  const res = makeSearch([
    {
      intent: { raw: 'palak', type: 'grocery', canonicalQuery: 'Fresh Spinach', qty: '500g' },
      matched: true,
      catalogItem: { id: 'g1', canonicalName: 'Fresh Spinach', category: 'grocery', saltComposition: null, packSize: '500g', dietaryTags: [] },
      smartSwapSuggestion: null,
      dietaryFlags: [],
      platformResults: [
        makePr({ platform: 'amazon_now', status: 'not_serviceable' }),
        makePr({ platform: 'blinkit', status: 'ok' }),
        makePr({ platform: 'zepto', status: 'ok' }),
      ],
      fallbackSearchUrls: {},
      needsDiscovery: false,
    },
  ]);

  const plan = buildLiveCheckPlan(res);
  assert.equal(plan.tasks.length, 1);
  assert.equal(plan.tasks[0].platform, 'blinkit');
  assert.ok(plan.skippedStores.some((s) => s.platform === 'amazon_now'));
});
