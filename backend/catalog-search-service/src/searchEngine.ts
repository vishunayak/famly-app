import {
  buildFallbackSearchUrl,
  GROCERY_STALE_HOURS,
  isRecheckExpired,
  isStockCapActive,
  MEDICINE_STALE_HOURS,
  PINCODE_CLUSTER_MAP,
  PLATFORM_LABELS,
  PLATFORMS_BY_CATEGORY,
  QUICK_COMMERCE_PLATFORMS,
  resolvePincodeCluster,
  STOCK_CAP_TTL_MINUTES,
  type AdapterMode,
  type CatalogRepository,
  type HealthResponsePayload,
  type PincodeCluster,
  type PincodeServiceabilityRecord,
  type PlatformHistorySummary,
  type PlatformKey,
  type PlatformServiceabilityRecord,
  type SearchItemGroup,
  type SearchPlatformResult,
  type SearchRequestPayload,
  type SearchResponsePayload,
  type SmartSwapSuggestion,
} from '../../shared/src';
import { parseNaturalQuery } from './parser';
import { computePackRecommendation, formatMeasure, parseMeasure } from './quantityHelper';
import { evaluateDietaryAndClinicalFlags, isExactSaltSwapMatch, matchCatalogItem } from './ruleMatcher';

function getAdapterMode(): AdapterMode {
  return process.env.ADAPTER_MODE === 'live' ? 'live' : 'mock';
}

function computeStaleness(
  category: 'medicine' | 'grocery',
  lastSyncedAt: string | null
): { isStale: boolean; ageHours: number | null } {
  if (!lastSyncedAt) return { isStale: true, ageHours: null };
  const ageMs = Date.now() - new Date(lastSyncedAt).getTime();
  const ageHours = Math.max(0, Math.round((ageMs / 3_600_000) * 10) / 10);
  const threshold = category === 'medicine' ? MEDICINE_STALE_HOURS : GROCERY_STALE_HOURS;
  return { isStale: ageHours > threshold, ageHours };
}

export function resolveEffectiveStatus(
  pinRec: PincodeServiceabilityRecord | undefined,
  clusterRec: PlatformServiceabilityRecord | undefined
): {
  effectiveStatus: 'serviceable' | 'not_serviceable' | 'unknown';
  serviceable: boolean | null;
  recheckAfter: string | null;
  confidence: 'verified_webview' | 'household_confirmed' | 'http_probe' | 'unverified';
  lastCheckedAt: string | null;
} {
  if (pinRec) {
    if (pinRec.serviceable === true) {
      return {
        effectiveStatus: 'serviceable',
        serviceable: true,
        recheckAfter: null,
        confidence: pinRec.confidence,
        lastCheckedAt: pinRec.lastCheckedAt,
      };
    }
    if (pinRec.serviceable === false) {
      if (isRecheckExpired(pinRec.recheckAfter)) {
        // 30-day TTL expired: automatically reopen as "unknown" for re-verification
        return {
          effectiveStatus: 'unknown',
          serviceable: null,
          recheckAfter: pinRec.recheckAfter,
          confidence: pinRec.confidence,
          lastCheckedAt: pinRec.lastCheckedAt,
        };
      }
      return {
        effectiveStatus: 'not_serviceable',
        serviceable: false,
        recheckAfter: pinRec.recheckAfter,
        confidence: pinRec.confidence,
        lastCheckedAt: pinRec.lastCheckedAt,
      };
    }
    return {
      effectiveStatus: 'unknown',
      serviceable: null,
      recheckAfter: pinRec.recheckAfter,
      confidence: pinRec.confidence,
      lastCheckedAt: pinRec.lastCheckedAt,
    };
  }

  if (clusterRec) {
    if (clusterRec.status === 'serviceable') {
      return {
        effectiveStatus: 'serviceable',
        serviceable: true,
        recheckAfter: null,
        confidence:
          clusterRec.verification_source === 'webview_verified' ||
          clusterRec.verification_source === 'webview_auto'
            ? 'verified_webview'
            : clusterRec.verification_source === 'household_confirmed'
            ? 'household_confirmed'
            : 'http_probe',
        lastCheckedAt: clusterRec.last_checked_at,
      };
    }
    if (clusterRec.status === 'not_serviceable') {
      return {
        effectiveStatus: 'not_serviceable',
        serviceable: false,
        recheckAfter: null,
        confidence:
          clusterRec.verification_source === 'webview_verified'
            ? 'verified_webview'
            : 'household_confirmed',
        lastCheckedAt: clusterRec.last_checked_at,
      };
    }
  }

  return {
    effectiveStatus: 'unknown',
    serviceable: null,
    recheckAfter: null,
    confidence: 'unverified',
    lastCheckedAt: null,
  };
}

export function buildKiranaShareText(pincode: string, itemLabels: string[]): string {
  const list =
    itemLabels.length > 0
      ? itemLabels.map((label, idx) => `${idx + 1}. ${label}`).join('\n')
      : '1. Daily groceries list';
  return `Namaste, please share availability & total bill for delivery to PIN ${pincode}:\n${list}\nThank you!`;
}

export async function buildServiceabilitySummary(
  repo: CatalogRepository,
  pincode: string
) {
  const cleanPin = String(pincode || '560066').trim();
  const cluster = resolvePincodeCluster(cleanPin);
  if (!cluster) {
    return {
      ok: true,
      pincode: cleanPin,
      cluster: null,
      records: [],
      kiranaFallbackRecommended: false,
      kiranaShareText: null as string | null,
    };
  }

  const [pinList, clusterList] = await Promise.all([
    repo.listPincodeServiceability(cleanPin),
    repo.listServiceabilityByCluster(cluster),
  ]);
  const pinMap = new Map(pinList.map((r) => [r.platform, r]));
  const clusterMap = new Map(clusterList.map((r) => [r.platform, r]));

  const allPlatforms: PlatformKey[] = [
    'tata1mg',
    'amazon_pharmacy',
    'amazon_now',
    'flipkart',
    'blinkit',
    'firstclub',
    'zepto',
  ];

  const records = allPlatforms.map((platform) => {
    const pinRec = pinMap.get(platform);
    const clusterRec = clusterMap.get(platform);
    const eff = resolveEffectiveStatus(pinRec, clusterRec);
    return {
      platform,
      pincode: cleanPin,
      pincodeCluster: cluster,
      status: eff.effectiveStatus,
      serviceable: eff.serviceable,
      confidence: eff.confidence,
      recheckAfter: eff.recheckAfter,
      recheckExpired: Boolean(pinRec?.serviceable === false && isRecheckExpired(pinRec?.recheckAfter)),
      activeUserCount: pinRec?.activeUserCount ?? 0,
      lastCheckedAt: eff.lastCheckedAt,
      etaLabel: pinRec?.etaLabel ?? clusterRec?.eta_label ?? null,
      note: pinRec?.note ?? clusterRec?.note ?? null,
    };
  });

  const qcRecords = records.filter((r) => QUICK_COMMERCE_PLATFORMS.includes(r.platform));
  const kiranaFallbackRecommended =
    qcRecords.length === QUICK_COMMERCE_PLATFORMS.length &&
    qcRecords.every((r) => r.status === 'not_serviceable');

  return {
    ok: true,
    pincode: cleanPin,
    cluster,
    records,
    kiranaFallbackRecommended,
    kiranaShareText: kiranaFallbackRecommended ? buildKiranaShareText(cleanPin, []) : null,
  };
}

export async function runCatalogSearch(
  repo: CatalogRepository,
  payload: SearchRequestPayload
): Promise<SearchResponsePayload> {
  const startedAt = Date.now();
  const rawQuery = String(payload.rawQuery || '').trim();
  const pincode = String(payload.pincode || '560066').trim();
  const householdRules = Array.isArray(payload.householdRules) ? payload.householdRules : [];
  const activeConditions = Array.isArray(payload.activeConditions) ? payload.activeConditions : [];
  const pincodeCluster = resolvePincodeCluster(pincode);
  const inCoverage = pincodeCluster !== null;
  const mode = getAdapterMode();

  const intents = parseNaturalQuery(rawQuery);
  const [catalogItems, adapterHealthList, clusterServList, pinServList] = await Promise.all([
    repo.listCatalogItems(),
    repo.listAdapterHealth(),
    pincodeCluster ? repo.listServiceabilityByCluster(pincodeCluster) : Promise.resolve([]),
    inCoverage ? repo.listPincodeServiceability(pincode) : Promise.resolve([]),
  ]);
  const healthMap = new Map(adapterHealthList.map((h) => [h.platform, h]));
  const clusterServMap = new Map(clusterServList.map((s) => [s.platform, s]));
  const pinServMap = new Map(pinServList.map((s) => [s.platform, s]));

  // Check whether ALL quick-commerce platforms (blinkit, zepto, firstclub) are unavailable for this PIN
  const kiranaFallbackRecommended =
    inCoverage &&
    QUICK_COMMERCE_PLATFORMS.every(
      (p) => resolveEffectiveStatus(pinServMap.get(p), clusterServMap.get(p)).effectiveStatus === 'not_serviceable'
    );

  let catalogHits = 0;
  let catalogMisses = 0;
  let staleOffers = 0;
  const degradedSet = new Set<PlatformKey>();
  const groceryLabels: string[] = [];
  const results: SearchItemGroup[] = [];

  for (const intent of intents) {
    const matchedItem = matchCatalogItem(catalogItems, intent.canonicalQuery, intent.type);
    if (matchedItem) catalogHits += 1;
    else catalogMisses += 1;

    if (intent.type === 'grocery') {
      const label = matchedItem?.canonical_name || intent.canonicalQuery;
      groceryLabels.push(intent.qty && intent.qty !== '1' ? `${intent.qty} ${label}` : label);
    }

    const dietaryFlags = evaluateDietaryAndClinicalFlags(
      matchedItem,
      householdRules,
      activeConditions
    );

    const platforms = PLATFORMS_BY_CATEGORY[intent.type];
    const [offers, historyRows] =
      matchedItem && pincodeCluster
        ? await Promise.all([
            repo.listOffersForItem(matchedItem.id, pincodeCluster),
            repo.listPriceHistoryForItem(matchedItem.id, pincodeCluster, 60),
          ])
        : [[], []];
    const offerMap = new Map(offers.map((o) => [o.platform, o]));
    const historyByPlatform = new Map<PlatformKey, PlatformHistorySummary>();
    for (const p of platforms) {
      const rows = historyRows.filter((r) => r.platform === p);
      if (rows.length === 0) continue;
      const priced = rows
        .map((r) => r.price)
        .filter((v): v is number => typeof v === 'number' && v > 0);
      const stockRows = rows.filter((r) => typeof r.in_stock === 'boolean');
      const inStockCount = stockRows.filter((r) => r.in_stock === true).length;
      historyByPlatform.set(p, {
        samples: rows.length,
        avgPrice:
          priced.length > 0
            ? Math.round(priced.reduce((sum, v) => sum + v, 0) / priced.length)
            : null,
        minPrice: priced.length > 0 ? Math.min(...priced) : null,
        inStockRate:
          stockRows.length > 0
            ? Math.round((inStockCount / stockRows.length) * 100) / 100
            : null,
        lastVerifiedAt: rows[0].observed_at,
      });
    }

    const fallbackSearchUrls: Record<string, string> = {};
    const platformResults: SearchPlatformResult[] = platforms.map((platform) => {
      const fallbackUrl = buildFallbackSearchUrl(platform, matchedItem?.canonical_name || intent.canonicalQuery);
      fallbackSearchUrls[platform] = fallbackUrl;

      const health = healthMap.get(platform);
      const circuitState = health?.state ?? 'closed';
      if (circuitState === 'degraded') {
        degradedSet.add(platform);
      }

      if (!inCoverage) {
        return {
          platform,
          status: 'out_of_coverage',
          circuitState,
          storeUrl: null,
          fallbackSearchUrl: fallbackUrl,
          lastSeenPrice: null,
          mrpPrice: null,
          inStock: null,
          etaLabel: null,
          lastSyncedAt: null,
          isStale: true,
          ageHours: null,
          verificationSource: null,
          freshnessSource: null,
          serviceable: null,
          confidence: 'unverified',
          recheckAfter: null,
          error: `PIN ${pincode} is not a valid 6-digit Indian PIN code.`,
        };
      }

      const eff = resolveEffectiveStatus(pinServMap.get(platform), clusterServMap.get(platform));

      if (eff.effectiveStatus === 'not_serviceable') {
        return {
          platform,
          status: 'not_serviceable',
          circuitState,
          storeUrl: null,
          fallbackSearchUrl: fallbackUrl,
          lastSeenPrice: null,
          mrpPrice: null,
          inStock: false,
          etaLabel: null,
          lastSyncedAt: eff.lastCheckedAt,
          isStale: false,
          ageHours: null,
          verificationSource: eff.confidence === 'verified_webview' ? 'webview_verified' : 'household_confirmed',
          freshnessSource: null,
          serviceable: false,
          confidence: eff.confidence,
          recheckAfter: eff.recheckAfter,
          error: `${PLATFORM_LABELS[platform]} marked unavailable for ${pincode}`,
        };
      }

      if (eff.effectiveStatus === 'unknown') {
        return {
          platform,
          status: 'unknown',
          circuitState,
          storeUrl: null,
          fallbackSearchUrl: fallbackUrl,
          lastSeenPrice: null,
          mrpPrice: null,
          inStock: null,
          etaLabel: null,
          lastSyncedAt: eff.lastCheckedAt,
          isStale: false,
          ageHours: null,
          verificationSource: 'unverified',
          freshnessSource: null,
          serviceable: null,
          confidence: eff.confidence,
          recheckAfter: eff.recheckAfter,
          error: `Not checked in ${pincode} yet — open in app to verify`,
        };
      }

      if (circuitState === 'degraded') {
        return {
          platform,
          status: 'degraded',
          circuitState,
          storeUrl: offerMap.get(platform)?.store_url ?? null,
          fallbackSearchUrl: fallbackUrl,
          lastSeenPrice: null,
          mrpPrice: null,
          inStock: null,
          etaLabel: null,
          lastSyncedAt: health?.last_success_at ?? null,
          isStale: true,
          ageHours: computeStaleness(intent.type, health?.last_success_at ?? null).ageHours,
          verificationSource: eff.confidence === 'verified_webview' ? 'webview_verified' : 'household_confirmed',
          freshnessSource: null,
          serviceable: eff.serviceable,
          confidence: eff.confidence,
          recheckAfter: eff.recheckAfter,
          error: health?.last_error || `${platform} live sync paused`,
        };
      }

      const offer = offerMap.get(platform);
      if (!offer) {
        return {
          platform,
          status: 'empty',
          circuitState,
          storeUrl: null,
          fallbackSearchUrl: fallbackUrl,
          lastSeenPrice: null,
          mrpPrice: null,
          inStock: null,
          etaLabel: null,
          lastSyncedAt: eff.lastCheckedAt,
          isStale: true,
          ageHours: null,
          verificationSource: eff.confidence === 'verified_webview' ? 'webview_verified' : 'household_confirmed',
          freshnessSource: null,
          serviceable: eff.serviceable,
          confidence: eff.confidence,
          recheckAfter: eff.recheckAfter,
        };
      }

      const { isStale, ageHours } = computeStaleness(intent.type, offer.last_synced_at);
      if (isStale) staleOffers += 1;

      // Apply short 30-min TTL strictly to live stock / max-order caps
      const capTimestamp = offer.stock_cap_observed_at || (offer.freshness_source === 'webview_snapshot' ? offer.last_synced_at : null);
      const hasFreshCap =
        (offer.available_qty !== null && offer.available_qty !== undefined) ||
        (offer.max_order_qty !== null && offer.max_order_qty !== undefined);
      const capIsActive = hasFreshCap && (capTimestamp ? isStockCapActive(capTimestamp) : offer.freshness_source !== 'webview_snapshot');
      const effectiveAvailQty = capIsActive ? offer.available_qty : null;
      const effectiveMaxQty = capIsActive ? offer.max_order_qty : null;
      const stockCapExpiresAt =
        capIsActive && capTimestamp
          ? new Date(new Date(capTimestamp).getTime() + STOCK_CAP_TTL_MINUTES * 60 * 1000).toISOString()
          : null;
      const isLiveStockVerified =
        offer.freshness_source === 'webview_snapshot' && isStockCapActive(offer.last_synced_at);

      const isLiveVerifiedPrice =
        offer.freshness_source === 'webview_snapshot' && offer.last_seen_price !== null;
      const effectivePrice = isLiveVerifiedPrice ? offer.last_seen_price : null;
      const effectiveMrp = isLiveVerifiedPrice ? offer.mrp_price : null;
      const effectiveInStock =
        offer.freshness_source === 'webview_snapshot' ? offer.in_stock : null;

      const packRec = computePackRecommendation(
        intent.qty,
        offer.pack_label || matchedItem?.pack_size,
        effectivePrice,
        effectiveMrp,
        effectiveAvailQty,
        effectiveMaxQty
      );

      return {
        platform,
        status: 'ok',
        circuitState,
        storeUrl: offer.store_url,
        fallbackSearchUrl: fallbackUrl,
        packLabel: packRec.packLabel,
        recommendedQty: packRec.recommendedQty,
        requestedPacks: packRec.requestedPacks,
        maxOrderQty: packRec.maxOrderQty,
        availableQty: packRec.availableQty,
        isPartialFulfillment: packRec.isPartialFulfillment,
        isLiveStockVerified,
        stockCapExpiresAt,
        totalRecommendedPrice: packRec.totalPrice,
        totalRecommendedMrp: packRec.totalMrp,
        quantityNote: packRec.quantityNote,
        lastSeenPrice: effectivePrice,
        mrpPrice: effectiveMrp,
        inStock: effectiveInStock,
        priceVerified: isLiveVerifiedPrice,
        subStore: offer.sub_store ?? null,
        confirmedPin: offer.confirmed_pin ?? null,
        historySummary: historyByPlatform.get(platform) ?? null,
        etaLabel: offer.eta_label,
        lastSyncedAt: offer.last_synced_at,
        isStale,
        ageHours,
        verificationSource: eff.confidence === 'verified_webview' ? 'webview_verified' : 'household_confirmed',
        freshnessSource: offer.freshness_source ?? 'sync_worker',
        serviceable: true,
        confidence: eff.confidence,
        recheckAfter: null,
      };
    });

    const statusRank: Record<SearchPlatformResult['status'], number> = {
      ok: 0,
      unknown: 1,
      empty: 2,
      degraded: 3,
      unavailable: 4,
      out_of_coverage: 5,
      not_serviceable: 6,
    };
    platformResults.sort((a, b) => statusRank[a.status] - statusRank[b.status]);

    const smartSwapSuggestion: SmartSwapSuggestion | null =
      matchedItem &&
      matchedItem.category === 'medicine' &&
      matchedItem.generic_alternative &&
      isExactSaltSwapMatch(matchedItem)
        ? {
            brandedName: matchedItem.canonical_name,
            genericName: matchedItem.generic_alternative.name,
            saltComposition: matchedItem.generic_alternative.salt_composition,
            manufacturer: matchedItem.generic_alternative.manufacturer,
            packSize: matchedItem.generic_alternative.pack_size,
            genericPriceInr: matchedItem.generic_alternative.price_inr,
            savingsEstimateInr: matchedItem.generic_alternative.savings_estimate_inr,
            inStock: matchedItem.generic_alternative.in_stock,
            requiresConfirmation: true,
          }
        : null;

    // Build honest partial-fulfillment / split-cart warning when no single platform covers requested qty
    const okPlatforms = platformResults.filter((p) => p.status === 'ok');
    let fulfillmentWarning: string | null = null;
    if (okPlatforms.length > 0 && okPlatforms.every((p) => p.isPartialFulfillment)) {
      const reqM = parseMeasure(intent.qty);
      if (reqM && reqM.unit !== 'count') {
        const parts: string[] = [];
        let covered = 0;
        for (const p of okPlatforms) {
          const pm = parseMeasure(p.packLabel);
          if (pm && pm.unit === reqM.unit && p.recommendedQty) {
            const amt = pm.value * p.recommendedQty;
            covered += amt;
            parts.push(`${PLATFORM_LABELS[p.platform]} (${p.recommendedQty}×${p.packLabel})`);
          }
        }
        const shortfall = Math.max(0, reqM.value - covered);
        fulfillmentWarning =
          shortfall > 0
            ? `Partial stock: ${parts.join(' + ')} covers ${formatMeasure(covered, reqM.unit)} of ${formatMeasure(reqM.value, reqM.unit)} — ${formatMeasure(shortfall, reqM.unit)} still needed`
            : `Split needed: ${parts.join(' + ')} fulfills full ${formatMeasure(reqM.value, reqM.unit)}`;
      } else {
        fulfillmentWarning = 'No single store has full requested quantity in stock — split order or verify live limits.';
      }
    }

    results.push({
      intent,
      matched: Boolean(matchedItem),
      catalogItem: matchedItem
        ? {
            id: matchedItem.id,
            canonicalName: matchedItem.canonical_name,
            category: matchedItem.category,
            saltComposition: matchedItem.salt_composition,
            packSize: matchedItem.pack_size,
            dietaryTags: matchedItem.dietary_tags,
          }
        : null,
      smartSwapSuggestion,
      dietaryFlags,
      fulfillmentWarning,
      platformResults,
      fallbackSearchUrls,
      needsDiscovery: !matchedItem,
    });
  }

  return {
    request: {
      rawQuery,
      pincode,
      pincodeCluster,
      inCoverage,
      householdRules,
      activeConditions,
      adapterMode: mode,
    },
    results,
    summary: {
      totalIntents: intents.length,
      catalogHits,
      catalogMisses,
      degradedPlatforms: Array.from(degradedSet),
      staleOffers,
      outOfCoverage: !inCoverage,
      kiranaFallbackRecommended,
      kiranaShareText: kiranaFallbackRecommended
        ? buildKiranaShareText(pincode, groceryLabels)
        : null,
      totalLatencyMs: Date.now() - startedAt,
    },
  };
}

export async function buildHealthSnapshot(repo: CatalogRepository): Promise<HealthResponsePayload> {
  const adapters = await repo.listAdapterHealth();
  const anyDegraded = adapters.some((a) => a.state === 'degraded');

  const lastSyncedByPincode: Record<string, string | null> = {};
  const serviceabilityByPincode: Record<string, PlatformServiceabilityRecord[]> = {};
  for (const [pincode, cluster] of Object.entries(PINCODE_CLUSTER_MAP)) {
    const timestamps = adapters
      .map((a) => a.last_synced_by_cluster[cluster as PincodeCluster])
      .filter((t): t is string => Boolean(t))
      .sort()
      .reverse();
    lastSyncedByPincode[pincode] = timestamps[0] ?? null;
    serviceabilityByPincode[pincode] = await repo.listServiceabilityByCluster(cluster as PincodeCluster);
  }

  return {
    ok: true,
    status: anyDegraded ? 'degraded' : 'ok',
    service: 'catalog-search-service',
    adapterMode: getAdapterMode(),
    supportedPincodes: PINCODE_CLUSTER_MAP,
    lastSyncedByPincode,
    serviceabilityByPincode,
    adapters,
    timestamp: new Date().toISOString(),
  };
}
