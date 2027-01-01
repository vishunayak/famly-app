import type { CatalogPlatformKey, CatalogSearchResult } from './catalogApi';

export interface LiveCheckTask {
  id: string;
  platform: CatalogPlatformKey;
  platformLabel: string;
  category: 'medicine' | 'grocery';
  canonicalId?: string;
  itemName: string;
  query: string;
  requestedQty: string;
  packLabel?: string | null;
  searchUrl: string;
  expectedSalt?: string | null;
  reason: string;
}

export interface LiveCheckPlan {
  pincode: string;
  recommendedStores: Array<{
    platform: CatalogPlatformKey;
    label: string;
    category: 'medicine' | 'grocery';
    itemCount: number;
    reason: string;
    evidenceNote: string | null;
  }>;
  skippedStores: Array<{
    platform: CatalogPlatformKey;
    label: string;
    reason: string;
  }>;
  tasks: LiveCheckTask[];
}

const PILOT_LABELS: Record<CatalogPlatformKey, string> = {
  tata1mg: 'Tata 1mg',
  amazon_pharmacy: 'Amazon Pharmacy',
  amazon_now: 'Amazon Now',
  flipkart: 'Flipkart',
  blinkit: 'Blinkit',
  firstclub: 'FirstClub',
  zepto: 'Zepto',
};

function buildGuidedSearchUrl(platform: CatalogPlatformKey, query: string): string {
  const q = encodeURIComponent(query.trim() || 'essentials');
  switch (platform) {
    case 'tata1mg':
      return `https://www.1mg.com/search/all?name=${q}`;
    case 'amazon_now':
      return `https://www.amazon.in/s?k=${q}&i=nowstore`;
    case 'amazon_pharmacy':
      return `https://www.amazon.in/s?k=${q}`;
    case 'flipkart':
      return `https://www.flipkart.com/search?q=${q}`;
    case 'blinkit':
      return `https://blinkit.com/s/?q=${q}`;
    case 'zepto':
      return `https://www.zeptonow.com/search?query=${q}`;
    case 'firstclub':
      return 'https://www.firstclub.site/';
  }
}

/**
 * Recommends the best stores to check live for the user's current Care List
 * (focused pilot: Tata 1mg for medicines + Amazon Now for groceries),
 * respecting Firestore serviceability and avoiding unverified/unavailable stores.
 */
export function buildLiveCheckPlan(res: CatalogSearchResult): LiveCheckPlan {
  const pincode = res.request.pincode;
  const tasks: LiveCheckTask[] = [];
  const skippedMap = new Map<CatalogPlatformKey, { platform: CatalogPlatformKey; label: string; reason: string }>();

  res.results.forEach((group, idx) => {
    const isMed = group.intent.type === 'medicine';
    // Prioritize Tata 1mg / Amazon Pharmacy for meds and Amazon Now first for groceries,
    // while seamlessly unlocking serviceable Blinkit/Zepto/FirstClub/Flipkart alternatives!
    const preferredOrder: CatalogPlatformKey[] = isMed
      ? ['tata1mg', 'amazon_pharmacy']
      : ['amazon_now', 'blinkit', 'zepto', 'firstclub', 'flipkart'];

    const byPlatform = new Map(group.platformResults.map((p) => [p.platform, p]));

    // Track unavailable stores transparently (and note non-pilot stores cleanly)
    group.platformResults.forEach((pr) => {
      if (pr.status === 'not_serviceable' && !skippedMap.has(pr.platform)) {
        skippedMap.set(pr.platform, {
          platform: pr.platform,
          label: PILOT_LABELS[pr.platform] || pr.platform,
          reason: `Doesn't deliver to ${pincode}`,
        });
      }
    });

    // Pick only the focused pilot stores (Tata 1mg / Amazon Now, fallback Amazon Pharmacy for meds),
    // ranked by real historical evidence (in-stock rate & avgPrice) when available!
    const candidates = preferredOrder
      .map((k) => byPlatform.get(k))
      .filter((pr): pr is NonNullable<typeof pr> => Boolean(pr && pr.status !== 'not_serviceable'))
      .sort((a, b) => {
        const ha = a.historySummary;
        const hb = b.historySummary;
        const stockA = ha?.inStockRate ?? 0.5;
        const stockB = hb?.inStockRate ?? 0.5;
        if (Math.abs(stockB - stockA) > 0.15) return stockB - stockA;
        if (ha?.avgPrice && hb?.avgPrice && ha.avgPrice !== hb.avgPrice) {
          return ha.avgPrice - hb.avgPrice;
        }
        return preferredOrder.indexOf(a.platform) - preferredOrder.indexOf(b.platform);
      });

    const chosen = candidates[0];
    if (!chosen) return;

    const itemName = group.catalogItem?.canonicalName || group.intent.canonicalQuery;
    const query = (group.catalogItem?.canonicalName || group.intent.canonicalQuery)
      .replace(/\([^)]*\)/g, '')
      .replace(/\//g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    tasks.push({
      id: `${chosen.platform}-${group.catalogItem?.id || idx}`,
      platform: chosen.platform,
      platformLabel: PILOT_LABELS[chosen.platform] || chosen.platform,
      category: group.intent.type,
      canonicalId: group.catalogItem?.id,
      itemName,
      query,
      requestedQty: group.intent.qty,
      packLabel: chosen.packLabel || group.catalogItem?.packSize || null,
      searchUrl: buildGuidedSearchUrl(chosen.platform, query),
      expectedSalt: group.catalogItem?.saltComposition || null,
      reason: isMed
        ? 'Medicines & exact-salt match'
        : 'Groceries for this delivery area',
    });
  });

  // Sort so all Tata 1mg items run together, then Amazon Now items (smoother session flow!)
  tasks.sort((a, b) => {
    const order = (p: CatalogPlatformKey) => (p === 'tata1mg' ? 0 : p === 'amazon_now' ? 1 : 2);
    return order(a.platform) - order(b.platform);
  });

  const storeCounts = new Map<
    CatalogPlatformKey,
    {
      count: number;
      category: 'medicine' | 'grocery';
      reason: string;
      samples: number;
      itemsWithPrice: number;
      singleAvgPrice: number | null;
    }
  >();
  tasks.forEach((t) => {
    const prev = storeCounts.get(t.platform);
    const matchingGroup = res.results.find(
      (g) =>
        (Boolean(t.canonicalId) && g.catalogItem?.id === t.canonicalId) ||
        g.intent.canonicalQuery === t.itemName ||
        g.catalogItem?.canonicalName === t.itemName
    );
    const hist = matchingGroup?.platformResults.find((p) => p.platform === t.platform)?.historySummary ?? null;
    const samples = (prev?.samples ?? 0) + (hist?.samples ?? 0);
    const hasPrice = Boolean(hist?.avgPrice);
    const itemsWithPrice = (prev?.itemsWithPrice ?? 0) + (hasPrice ? 1 : 0);
    storeCounts.set(t.platform, {
      count: (prev?.count ?? 0) + 1,
      category: t.category,
      reason: t.reason,
      samples,
      itemsWithPrice,
      singleAvgPrice: hasPrice ? hist!.avgPrice : prev?.singleAvgPrice ?? null,
    });
  });

  const recommendedStores = Array.from(storeCounts.entries()).map(([platform, info]) => {
    let evidenceNote: string | null = null;
    if (info.samples > 0) {
      const checksText = `${info.samples} previous check${info.samples === 1 ? '' : 's'}`;
      if (info.itemsWithPrice === 1 && info.singleAvgPrice) {
        evidenceNote = `Avg price ₹${info.singleAvgPrice} · ${checksText}`;
      } else {
        evidenceNote = checksText;
      }
    }
    return {
      platform,
      label: PILOT_LABELS[platform] || platform,
      category: info.category,
      itemCount: info.count,
      reason: info.reason,
      evidenceNote,
    };
  });

  return {
    pincode,
    recommendedStores,
    skippedStores: Array.from(skippedMap.values()),
    tasks,
  };
}
