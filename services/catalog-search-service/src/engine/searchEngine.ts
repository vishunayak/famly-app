import { parseNaturalQuery } from '../parser/queryParser';
import { evaluateHealthAndRuleFlags } from '../catalog/masterCatalog';
import {
  CACHE_COLLECTION,
  CACHE_TTL_SECONDS,
  CATALOG_COLLECTION,
  findCatalogItem,
  getCachedSearch,
  getStoreMode,
  loadCatalogItems,
  setCachedSearch,
} from '../store/catalogStore';
import { getAdaptersForType, PLATFORM_ADAPTERS } from '../adapters';
import type {
  AdapterMode,
  AdapterSearchResult,
  CircuitStatusSnapshot,
  ItemSearchGroup,
  PlatformKey,
  SearchRequest,
  SearchResponse,
} from '../types';

const DEFAULT_TIMEOUT_MS = Number(process.env.ADAPTER_TIMEOUT_MS || 2500);

function getAdapterMode(): AdapterMode {
  return process.env.ADAPTER_MODE === 'live' ? 'live' : 'mock';
}

export function getHealthSnapshot(): {
  status: 'ok' | 'degraded';
  adapterMode: AdapterMode;
  storeMode: 'firestore' | 'memory';
  catalogCollection: string;
  cacheCollection: string;
  cacheTtlSeconds: number;
  adapters: CircuitStatusSnapshot[];
} {
  const adapters = PLATFORM_ADAPTERS.map((a) => a.getCircuitStatus());
  const anyDegraded = adapters.some((a) => a.state !== 'closed');
  return {
    status: anyDegraded ? 'degraded' : 'ok',
    adapterMode: getAdapterMode(),
    storeMode: getStoreMode(),
    catalogCollection: CATALOG_COLLECTION,
    cacheCollection: CACHE_COLLECTION,
    cacheTtlSeconds: CACHE_TTL_SECONDS,
    adapters,
  };
}

/**
 * 4-Step Search Resolution Pipeline (with Firestore Catalog & TTL Cache):
 *   1. Parse messy English/Hinglish text into structured intents.
 *   2. Load canonical master catalog (Firestore `catalog_items`, w/ memory fallback) + rule/condition flagging.
 *   3. Check TTL search cache (`catalog_search_cache`). On miss, run parallel platform adapters
 *      (Promise.allSettled + per-adapter timeout & circuit breaker) and cache healthy results back.
 *   4. Always attach clean deep-link fallbackSearchUrls for missing items or degraded adapters.
 */
export async function executeCatalogSearch(req: SearchRequest): Promise<SearchResponse> {
  const startedAt = Date.now();
  const rawQuery = String(req.rawQuery || '').trim();
  const pincode = String(req.pincode || '560038').trim();
  const householdRules = Array.isArray(req.householdRules) ? req.householdRules : [];
  const activeConditions = Array.isArray(req.activeConditions) ? req.activeConditions : [];
  const bypassCache = Boolean(req.bypassCache) || Boolean(process.env.SIMULATE_FAILURE?.trim());
  const mode = getAdapterMode();

  // Step 1: Parse query into structured intents
  const intents = parseNaturalQuery(rawQuery);

  // Step 2: Load canonical catalog from Firestore (or fallback memory)
  const { items: catalogItems, source: dataSource } = await loadCatalogItems();

  let catalogHits = 0;
  let catalogMisses = 0;
  let cacheHits = 0;
  let cacheMisses = 0;
  const degradedSet = new Set<PlatformKey>();
  const results: ItemSearchGroup[] = [];

  for (const intent of intents) {
    const canonicalItem = findCatalogItem(catalogItems, intent.canonicalQuery, intent.type);
    if (canonicalItem) {
      catalogHits += 1;
    } else {
      catalogMisses += 1;
    }

    const healthAndRuleFlags = evaluateHealthAndRuleFlags(
      canonicalItem,
      householdRules,
      activeConditions
    );

    const adapters = getAdaptersForType(intent.type);
    const cacheLookupKey = canonicalItem?.canonicalName || intent.canonicalQuery;
    const fallbackSearchUrls: Record<string, string> = {};
    for (const adapter of adapters) {
      fallbackSearchUrls[adapter.key] = adapter.buildFallbackSearchUrl(intent.canonicalQuery);
    }

    // Step 3a: Try TTL cache first (unless bypassed or simulating failure)
    let platformResults: AdapterSearchResult[] | null = null;
    let cacheStatus: 'hit' | 'miss' | 'bypass' = bypassCache ? 'bypass' : 'miss';
    let cacheAgeSeconds: number | undefined;

    if (!bypassCache) {
      const cached = await getCachedSearch(intent.type, pincode, cacheLookupKey, mode);
      if (cached) {
        platformResults = cached.entry.platformResults.map((r) => ({
          ...r,
          latencyMs: 0,
          fallbackSearchUrl: r.fallbackSearchUrl || fallbackSearchUrls[r.platform],
        }));
        cacheStatus = 'hit';
        cacheAgeSeconds = cached.ageSeconds;
        cacheHits += 1;
      }
    }

    // Step 3b: On cache miss, execute parallel platform adapters
    if (!platformResults) {
      cacheMisses += 1;
      const settled = await Promise.allSettled(
        adapters.map((adapter) =>
          adapter.search(intent.canonicalQuery, pincode, {
            mode,
            timeoutMs: DEFAULT_TIMEOUT_MS,
            canonicalItem,
            qty: intent.qty,
          })
        )
      );

      platformResults = settled.map((entry, idx) => {
        const adapter = adapters[idx];
        const fallbackUrl = fallbackSearchUrls[adapter.key];

        if (entry.status === 'fulfilled') {
          if (entry.value.circuitState !== 'closed') {
            degradedSet.add(adapter.key);
          }
          return {
            ...entry.value,
            fallbackSearchUrl: entry.value.fallbackSearchUrl || fallbackUrl,
          };
        }

        degradedSet.add(adapter.key);
        return {
          platform: adapter.key,
          status: 'unavailable',
          items: [],
          latencyMs: 0,
          fallbackSearchUrl: fallbackUrl,
          circuitState: adapter.getCircuitStatus().state,
          error: entry.reason instanceof Error ? entry.reason.message : String(entry.reason),
        };
      });

      // Persist healthy results to Firestore TTL cache for repeat searches
      await setCachedSearch(intent.type, pincode, cacheLookupKey, mode, platformResults);
    }

    results.push({
      intent,
      catalogMatch: canonicalItem
        ? {
            found: true,
            id: canonicalItem.id,
            canonicalName: canonicalItem.canonicalName,
            saltComposition: canonicalItem.type === 'medicine' ? canonicalItem.saltComposition : undefined,
            packOrUnit: canonicalItem.type === 'medicine' ? canonicalItem.packSize : canonicalItem.unit,
            dietaryTags: canonicalItem.type === 'grocery' ? canonicalItem.dietaryTags : undefined,
          }
        : { found: false },
      smartSwapSuggestion:
        canonicalItem && canonicalItem.type === 'medicine'
          ? canonicalItem.genericAlternative
          : undefined,
      healthAndRuleFlags,
      platformResults,
      fallbackSearchUrls,
      cacheStatus,
      cacheAgeSeconds,
    });
  }

  return {
    request: {
      rawQuery,
      pincode,
      householdRules,
      activeConditions,
      adapterMode: mode,
    },
    results,
    summary: {
      totalIntents: intents.length,
      catalogHits,
      catalogMisses,
      cacheHits,
      cacheMisses,
      dataSource,
      cacheTtlSeconds: CACHE_TTL_SECONDS,
      degradedPlatforms: Array.from(degradedSet),
      totalLatencyMs: Date.now() - startedAt,
    },
  };
}
