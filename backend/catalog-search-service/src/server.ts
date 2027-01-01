import express, { Request, Response } from 'express';
import {
  ALL_PLATFORMS,
  computeRecheckAfterIso,
  getClusterPincode,
  getEmulatorFirestore,
  FirestoreCatalogRepository,
  resolvePincodeCluster,
  type CatalogSnapshotPayload,
  type ItemCategory,
  type PersistedCartItem,
  type PincodeCluster,
  type PlacedOrderRecord,
  type PlatformKey,
  type SearchRequestPayload,
  type ServiceabilitySource,
  type ServiceabilityStatus,
} from '../../shared/src';
import { buildHealthSnapshot, buildServiceabilitySummary, runCatalogSearch } from './searchEngine';

function areaLabelForPin(pincode: string): string {
  if (pincode === '560066') return 'Whitefield / BLR East';
  if (pincode === '576106' || pincode === '576107') return 'Udupi';
  return `PIN ${pincode}`;
}

function sanitizeHouseholdKey(raw: unknown): string {
  const clean = String(raw || 'default')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
  return clean || 'default';
}

async function touchPincode(
  repo: FirestoreCatalogRepository,
  pincode: string,
  verifiedPlatform?: PlatformKey,
  verifiedAt?: string
): Promise<void> {
  const cluster = resolvePincodeCluster(pincode);
  if (!cluster) return;
  const existing = await repo.getPincode(pincode);
  const platforms = new Set<PlatformKey>(existing?.verified_platforms || []);
  if (verifiedPlatform) platforms.add(verifiedPlatform);
  await repo.upsertPincode({
    pincode,
    pincode_cluster: cluster,
    area_label: existing?.area_label || areaLabelForPin(pincode),
    verified_platforms: Array.from(platforms),
    last_active_at: new Date().toISOString(),
    last_verified_at: verifiedAt ?? existing?.last_verified_at ?? null,
  });
}

const PORT = Number(process.env.PORT || process.env.CATALOG_SEARCH_PORT || 4010);
const app = express();

app.disable('x-powered-by');
app.use(express.json({ limit: '512kb' }));

app.use((req: Request, res: Response, next) => {
  res.setHeader('Access-Control-Allow-Origin', process.env.CORS_ORIGIN || '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type,Authorization,Idempotency-Key,X-Idempotency-Key,X-Request-Id'
  );
  res.setHeader('Access-Control-Expose-Headers', 'Idempotency-Key,Idempotency-Replayed');
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});

app.get('/api/v1/health', async (_req: Request, res: Response) => {
  try {
    const repo = new FirestoreCatalogRepository(getEmulatorFirestore());
    const health = await buildHealthSnapshot(repo);
    res.status(200).json(health);
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Health check failed',
    });
  }
});

app.post('/api/v1/search', async (req: Request, res: Response) => {
  const body = (req.body || {}) as Partial<SearchRequestPayload>;
  if (!body.rawQuery || typeof body.rawQuery !== 'string' || !body.rawQuery.trim()) {
    res.status(400).json({ ok: false, error: 'rawQuery is required' });
    return;
  }
  const pincode = typeof body.pincode === 'string' && body.pincode.trim() ? body.pincode.trim() : '560066';

  try {
    const repo = new FirestoreCatalogRepository(getEmulatorFirestore());
    const result = await runCatalogSearch(repo, {
      rawQuery: body.rawQuery,
      pincode,
      householdRules: Array.isArray(body.householdRules) ? body.householdRules : [],
      activeConditions: Array.isArray(body.activeConditions) ? body.activeConditions : [],
    });
    // Track any valid 6-digit Indian PIN in `pincodes` collection (non-blocking)
    touchPincode(repo, pincode).catch(() => undefined);
    res.status(200).json({ ok: true, data: result });
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Search failed',
    });
  }
});

app.post('/api/v1/catalog/snapshot', async (req: Request, res: Response) => {
  const body = (req.body || {}) as Partial<CatalogSnapshotPayload>;
  const platform = String(body.platform || '').trim() as PlatformKey;
  const observedAt =
    typeof body.observedAt === 'string' && !Number.isNaN(Date.parse(body.observedAt))
      ? new Date(body.observedAt).toISOString()
      : new Date().toISOString();

  if (!ALL_PLATFORMS.includes(platform)) {
    res.status(400).json({ ok: false, error: 'Invalid or missing platform.' });
    return;
  }

  const resolvedPin =
    typeof body.pincode === 'string' && body.pincode.trim()
      ? body.pincode.trim()
      : body.pincodeCluster
      ? getClusterPincode(body.pincodeCluster)
      : '';
  const pincodeCluster = body.pincodeCluster || resolvePincodeCluster(resolvedPin);

  if (!pincodeCluster || (!resolvePincodeCluster(resolvedPin) && !/^pin-[1-9]\d{5}$/.test(pincodeCluster))) {
    res.status(400).json({
      ok: false,
      error: 'Expected a valid 6-digit Indian pincode or pincodeCluster.',
    });
    return;
  }

  const hasServiceabilityFlag = typeof body.serviceable === 'boolean';
  const hasCapSnapshot =
    typeof body.canonicalId === 'string' &&
    Boolean(body.canonicalId.trim()) &&
    ((typeof body.availableQty === 'number' && Number.isFinite(body.availableQty) && body.availableQty >= 0) ||
      (typeof body.maxOrderQty === 'number' && Number.isFinite(body.maxOrderQty) && body.maxOrderQty >= 0) ||
      typeof body.inStock === 'boolean');
  const hasPriceSnapshot =
    typeof body.canonicalId === 'string' &&
    Boolean(body.canonicalId.trim()) &&
    typeof body.price === 'number' &&
    Number.isFinite(body.price) &&
    body.price > 0 &&
    typeof body.sourceUrl === 'string' &&
    /^https:\/\//i.test(body.sourceUrl);

  if (!hasServiceabilityFlag && !hasPriceSnapshot && !hasCapSnapshot) {
    res.status(400).json({
      ok: false,
      error: 'Expected serviceability ({ platform, pincode, serviceable }), cap ({ canonicalId, platform, pincode, maxOrderQty/availableQty }), or price snapshot.',
    });
    return;
  }

  try {
    const repo = new FirestoreCatalogRepository(getEmulatorFirestore());
    const responseData: Record<string, unknown> = {};

    // 1. Serviceability snapshot with 30-day TTL on false
    if (hasServiceabilityFlag && resolvedPin) {
      const existingPin = await repo.getPincodeServiceability(platform, resolvedPin);
      const isServiceable = body.serviceable === true;
      const recheckAfter = isServiceable
        ? null
        : computeRecheckAfterIso(new Date(observedAt).getTime());

      const pinRecord = {
        id: `${platform}__${resolvedPin}`,
        platform,
        pincode: resolvedPin,
        pincode_cluster: pincodeCluster,
        serviceable: isServiceable,
        confidence: 'verified_webview' as const,
        recheckAfter,
        activeUserCount: Math.max(1, existingPin?.activeUserCount ?? 1),
        etaLabel: isServiceable ? existingPin?.etaLabel ?? 'Available' : null,
        note: isServiceable
          ? `Verified delivering to ${resolvedPin} via in-app WebView.`
          : `Marked unavailable for ${resolvedPin} (re-check after 30 days).`,
        lastCheckedAt: observedAt,
      };
      await repo.savePincodeServiceability(pinRecord);

      // Keep cluster-level view in sync as well
      await repo.saveServiceability({
        id: `${platform}__${pincodeCluster}`,
        platform,
        pincode_cluster: pincodeCluster,
        pincode: resolvedPin,
        status: isServiceable ? 'serviceable' : 'not_serviceable',
        verification_source: 'webview_verified',
        eta_label: pinRecord.etaLabel,
        http_status: null,
        note: pinRecord.note,
        last_checked_at: observedAt,
      });

      responseData.serviceability = pinRecord;
    }

    // 2. Price / stock / max-order-cap factual snapshot (strictly no descriptions, images, or PII)
    if (hasPriceSnapshot || hasCapSnapshot) {
      const rawId = body.canonicalId!.trim();
      const normalizedSlug = (categoryHint: ItemCategory, label: string) => {
        const prefix = categoryHint === 'medicine' ? 'med' : 'groc';
        const core = label
          .toLowerCase()
          .replace(/\([^)]*\)/g, ' ')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 44);
        return `${prefix}-${core || 'item'}`;
      };
      const isEphemeralSwapId = /^swap-\d+-\d+$/.test(rawId);
      const inferredCategory: ItemCategory =
        body.category === 'medicine' || rawId.startsWith('med-') ? 'medicine' : 'grocery';
      const inferredName =
        typeof body.itemName === 'string' && body.itemName.trim().length >= 2
          ? body.itemName.trim().slice(0, 80)
          : '';
      const canonicalId =
        isEphemeralSwapId && inferredName
          ? normalizedSlug(inferredCategory, inferredName)
          : rawId;

      let item = await repo.getCatalogItemById(canonicalId);

      // Auto-upsert newly discovered / swapped items on real verified snapshots
      if (!item && hasPriceSnapshot && !/^swap-\d+-\d+$/.test(canonicalId)) {
        const displayName =
          inferredName ||
          canonicalId
            .replace(/^(med|groc)-/, '')
            .replace(/-/g, ' ')
            .replace(/\b\w/g, (ch) => ch.toUpperCase());
        const aliasSet = new Set<string>([displayName.toLowerCase()]);
        if (Array.isArray(body.aliases)) {
          for (const a of body.aliases) {
            if (typeof a === 'string' && a.trim().length >= 2) {
              aliasSet.add(a.trim().toLowerCase().slice(0, 64));
            }
          }
        }
        const discoveredItem = {
          id: canonicalId,
          canonical_name: displayName,
          category: inferredCategory,
          aliases: Array.from(aliasSet),
          salt_composition: null,
          pack_size:
            typeof body.packLabel === 'string' && body.packLabel.trim()
              ? body.packLabel.trim().slice(0, 40)
              : '1 unit',
          dietary_tags: [],
          origin: 'discovered' as const,
          generic_alternative: null,
          last_synced_at: observedAt,
        };
        await repo.upsertCatalogItem(discoveredItem);
        item = discoveredItem;
        responseData.discoveredItem = {
          id: discoveredItem.id,
          canonicalName: discoveredItem.canonical_name,
          category: discoveredItem.category,
        };
      }

      if (!item) {
        res.status(404).json({ ok: false, error: `Unknown canonicalId: ${canonicalId}` });
        return;
      }
      const offerId = `${canonicalId}__${platform}__${pincodeCluster}`;
      const existingOffers = await repo.listOffersForItem(canonicalId, pincodeCluster);
      const existingOffer = existingOffers.find((o) => o.id === offerId);

      const price: number | null =
        hasPriceSnapshot ? Number(body.price) : existingOffer?.last_seen_price ?? null;
      const mrpPrice: number | null =
        price !== null
          ? hasPriceSnapshot &&
            typeof body.mrpPrice === 'number' &&
            Number.isFinite(body.mrpPrice) &&
            body.mrpPrice >= price
            ? body.mrpPrice
            : existingOffer?.mrp_price ?? price
          : existingOffer?.mrp_price ?? null;
      const availableQty =
        typeof body.availableQty === 'number' && Number.isFinite(body.availableQty) && body.availableQty >= 0
          ? body.availableQty
          : existingOffer?.available_qty ?? null;
      const maxOrderQty =
        typeof body.maxOrderQty === 'number' && Number.isFinite(body.maxOrderQty) && body.maxOrderQty >= 0
          ? body.maxOrderQty
          : existingOffer?.max_order_qty ?? null;
      const hasNewCap =
        typeof body.availableQty === 'number' || typeof body.maxOrderQty === 'number';

      const cleanPackLabel =
        typeof body.packLabel === 'string' && body.packLabel.trim()
          ? body.packLabel.trim().slice(0, 40)
          : existingOffer?.pack_label ?? item.pack_size;
      const cleanSubStore =
        typeof body.subStore === 'string' && body.subStore.trim()
          ? body.subStore.trim().slice(0, 40)
          : null;
      const cleanConfirmedPin =
        typeof body.confirmedPin === 'string' && /^[1-9]\d{5}$/.test(body.confirmedPin.trim())
          ? body.confirmedPin.trim()
          : resolvedPin || null;

      const offer = {
        id: offerId,
        item_id: canonicalId,
        platform,
        pincode: resolvedPin || getClusterPincode(pincodeCluster),
        pincode_cluster: pincodeCluster,
        store_url:
          hasPriceSnapshot
            ? body.sourceUrl!.trim()
            : existingOffer?.store_url || '',
        pack_label: cleanPackLabel,
        sub_store: cleanSubStore,
        confirmed_pin: cleanConfirmedPin,
        available_qty: availableQty,
        max_order_qty: maxOrderQty,
        stock_cap_observed_at: hasNewCap ? observedAt : existingOffer?.stock_cap_observed_at ?? null,
        last_seen_price: price,
        mrp_price: mrpPrice,
        in_stock:
          typeof body.inStock === 'boolean'
            ? body.inStock
            : availableQty === 0 || maxOrderQty === 0
            ? false
            : existingOffer?.in_stock ?? true,
        eta_label: cleanSubStore || existingOffer?.eta_label || 'Verified live',
        freshness_source: 'webview_snapshot' as const,
        last_synced_at: observedAt,
      };
      await repo.upsertOffer(offer);
      await touchPincode(repo, offer.pincode, platform, observedAt);

      const historyId = `${canonicalId}__${platform}__${pincodeCluster}__${Date.parse(observedAt) || Date.now()}_${Math.floor(Math.random() * 1000)}`;
      await repo.appendPriceHistory({
        id: historyId,
        item_id: canonicalId,
        platform,
        sub_store: cleanSubStore,
        pincode: offer.pincode,
        pincode_cluster: pincodeCluster,
        pack_label: cleanPackLabel,
        price,
        mrp_price: mrpPrice,
        in_stock: offer.in_stock,
        available_qty: availableQty,
        max_order_qty: maxOrderQty,
        source_url: offer.store_url || null,
        observed_at: observedAt,
      });

      Object.assign(responseData, { ...offer, historyId });
    }

    res.status(200).json({ ok: true, data: responseData });
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Snapshot write failed',
    });
  }
});

app.get('/api/v1/serviceability/:pincode', async (req: Request, res: Response) => {
  const pincode = String(req.params.pincode || '').trim();
  try {
    const repo = new FirestoreCatalogRepository(getEmulatorFirestore());
    const summary = await buildServiceabilitySummary(repo, pincode);
    res.status(200).json(summary);
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Serviceability lookup failed',
    });
  }
});

app.get('/api/v1/serviceability', async (req: Request, res: Response) => {
  const pincode = String(req.query.pincode || '560066').trim();
  try {
    const repo = new FirestoreCatalogRepository(getEmulatorFirestore());
    const summary = await buildServiceabilitySummary(repo, pincode);
    res.status(200).json(summary);
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Serviceability lookup failed',
    });
  }
});

app.post('/api/v1/serviceability', async (req: Request, res: Response) => {
  const body = (req.body || {}) as {
    platform?: PlatformKey;
    pincode?: string;
    status?: ServiceabilityStatus;
    etaLabel?: string | null;
    note?: string | null;
    verificationSource?: ServiceabilitySource;
  };
  const platform = String(body.platform || '').trim() as PlatformKey;
  const pincode = String(body.pincode || '').trim();
  const cluster = resolvePincodeCluster(pincode);
  const status = body.status;

  if (
    !ALL_PLATFORMS.includes(platform) ||
    !cluster ||
    (status !== 'serviceable' &&
      status !== 'not_serviceable' &&
      status !== 'unknown' &&
      status !== 'unverified_blocked')
  ) {
    res.status(400).json({
      ok: false,
      error: 'Expected { platform, pincode (6-digit Indian PIN), status (serviceable|not_serviceable|unknown|unverified_blocked) }.',
    });
    return;
  }

  try {
    const repo = new FirestoreCatalogRepository(getEmulatorFirestore());
    const existing = await repo.getServiceability(platform, cluster);
    const updated = {
      id: `${platform}__${cluster}`,
      platform,
      pincode_cluster: cluster,
      pincode,
      status,
      verification_source: body.verificationSource || ('webview_verified' as ServiceabilitySource),
      eta_label: status === 'serviceable' ? body.etaLabel ?? existing?.eta_label ?? 'Same day' : null,
      http_status: existing?.http_status ?? null,
      note:
        body.note ??
        (status === 'serviceable'
          ? `Verified available in ${pincode} via in-app WebView.`
          : `Verified NOT delivering to ${pincode} via in-app WebView.`),
      last_checked_at: new Date().toISOString(),
    };
    await repo.saveServiceability(updated);

    // If marked not serviceable, remove stale offers for this (platform, cluster)
    if (status === 'not_serviceable') {
      const offers = await repo.listOffersByCluster(cluster);
      await Promise.all(
        offers.filter((o) => o.platform === platform).map((o) => repo.deleteOffer(o.id))
      );
    }

    res.status(200).json({ ok: true, data: updated });
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Serviceability update failed',
    });
  }
});

app.post('/api/v1/sync/discover', async (req: Request, res: Response) => {
  const body = (req.body || {}) as {
    rawQuery?: string;
    categoryHint?: ItemCategory;
    pincode?: string;
  };
  const rawQuery = String(body.rawQuery || '').trim();
  if (!rawQuery) {
    res.status(400).json({ ok: false, error: 'rawQuery is required' });
    return;
  }
  const pincode = String(body.pincode || '560066').trim();

  try {
    const repo = new FirestoreCatalogRepository(getEmulatorFirestore());
    const record = await repo.enqueueDiscovery({
      rawQuery,
      normalizedQuery: rawQuery.toLowerCase(),
      categoryHint: body.categoryHint === 'medicine' ? 'medicine' : 'grocery',
      pincode,
      pincodeCluster: resolvePincodeCluster(pincode),
    });
    res.status(202).json({ ok: true, data: record });
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Discovery queue write failed',
    });
  }
});

// --- Redesigned Cache Overview, Pincodes, Item History, Active Cart & Orders ---
app.get('/api/v1/pincodes', async (_req: Request, res: Response) => {
  try {
    const repo = new FirestoreCatalogRepository(getEmulatorFirestore());
    const pincodes = await repo.listPincodes();
    res.status(200).json({ ok: true, data: { pincodes } });
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Failed to list pincodes' });
  }
});

app.get('/api/v1/catalog/overview', async (req: Request, res: Response) => {
  const pincode = typeof req.query.pincode === 'string' ? req.query.pincode.trim() : '';
  const cluster = pincode ? resolvePincodeCluster(pincode) : null;
  try {
    const repo = new FirestoreCatalogRepository(getEmulatorFirestore());
    const [items, pincodes, history, discoveryQueue] = await Promise.all([
      repo.listCatalogItems(),
      repo.listPincodes(),
      repo.listAllPriceHistory(25),
      repo.listDiscoveryQueue('pending'),
    ]);
    const offers = cluster
      ? await repo.listOffersByCluster(cluster)
      : (
          await Promise.all(
            Array.from(new Set(pincodes.map((p) => p.pincode_cluster))).map((c) =>
              repo.listOffersByCluster(c)
            )
          )
        ).flat();
    const verifiedOffers = offers.filter(
      (o) => o.freshness_source === 'webview_snapshot' && o.last_seen_price !== null
    );
    res.status(200).json({
      ok: true,
      data: {
        itemsCount: items.length,
        pincodes,
        verifiedOffersCount: verifiedOffers.length,
        verifiedOffers: verifiedOffers.slice(0, 20),
        historyCount: history.length,
        recentHistory: history.slice(0, 15),
        pendingDiscoveryCount: discoveryQueue.length,
        discoveryQueue: discoveryQueue.slice(0, 10),
        items: items.map((i) => ({
          id: i.id,
          canonicalName: i.canonical_name,
          category: i.category,
          packSize: i.pack_size,
          saltComposition: i.salt_composition,
        })),
      },
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Overview failed' });
  }
});

app.get('/api/v1/catalog/history/:itemId', async (req: Request, res: Response) => {
  const itemId = String(req.params.itemId || '').trim();
  const pincode = typeof req.query.pincode === 'string' && req.query.pincode.trim()
    ? req.query.pincode.trim()
    : '560066';
  const cluster = resolvePincodeCluster(pincode);
  if (!itemId || !cluster) {
    res.status(400).json({ ok: false, error: 'Valid itemId and 6-digit pincode required' });
    return;
  }
  try {
    const repo = new FirestoreCatalogRepository(getEmulatorFirestore());
    const [offers, history] = await Promise.all([
      repo.listOffersForItem(itemId, cluster),
      repo.listPriceHistoryForItem(itemId, cluster, 40),
    ]);
    const verifiedOffers = offers.filter(
      (o) => o.freshness_source === 'webview_snapshot' && o.last_seen_price !== null
    );
    res.status(200).json({
      ok: true,
      data: {
        itemId,
        pincode,
        pincodeCluster: cluster,
        verifiedOffers,
        history,
      },
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Item history lookup failed' });
  }
});

app.get('/api/v1/cart', async (req: Request, res: Response) => {
  const householdKey = sanitizeHouseholdKey(req.query.householdKey);
  try {
    const repo = new FirestoreCatalogRepository(getEmulatorFirestore());
    const cart = await repo.getActiveCart(householdKey);
    res.status(200).json({
      ok: true,
      data: cart ?? { household_key: householdKey, items: [], updated_at: new Date().toISOString() },
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Cart read failed' });
  }
});

app.put('/api/v1/cart', async (req: Request, res: Response) => {
  const body = (req.body || {}) as { householdKey?: string; items?: PersistedCartItem[] };
  const householdKey = sanitizeHouseholdKey(body.householdKey);
  if (!Array.isArray(body.items)) {
    res.status(400).json({ ok: false, error: 'items array is required' });
    return;
  }
  try {
    const repo = new FirestoreCatalogRepository(getEmulatorFirestore());
    const record = {
      household_key: householdKey,
      items: body.items.slice(0, 100),
      updated_at: new Date().toISOString(),
    };
    await repo.saveActiveCart(record);
    res.status(200).json({ ok: true, data: record });
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Cart write failed' });
  }
});

app.get('/api/v1/orders', async (req: Request, res: Response) => {
  const householdKey = sanitizeHouseholdKey(req.query.householdKey);
  try {
    const repo = new FirestoreCatalogRepository(getEmulatorFirestore());
    const orders = await repo.listOrderRecords(householdKey);
    res.status(200).json({ ok: true, data: { householdKey, orders } });
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Orders read failed' });
  }
});

app.post('/api/v1/orders', async (req: Request, res: Response) => {
  const body = (req.body || {}) as Partial<PlacedOrderRecord> & { householdKey?: string };
  const householdKey = sanitizeHouseholdKey(body.householdKey || body.household_key);
  const idemKey = String(req.header('idempotency-key') || req.header('x-idempotency-key') || '').trim();
  const safeIdemId = idemKey
    ? `ord_idem_${idemKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48)}`
    : '';
  const now = new Date().toISOString();
  const orderId =
    safeIdemId ||
    (typeof body.id === 'string' && body.id.trim()
      ? body.id.trim()
      : `ord_${Date.now()}_${Math.floor(Math.random() * 1000)}`);

  try {
    const repo = new FirestoreCatalogRepository(getEmulatorFirestore());
    if (idemKey) {
      const existingOrders = await repo.listOrderRecords(householdKey);
      const existing = existingOrders.find((o) => o.id === orderId);
      if (existing) {
        res.setHeader('Idempotency-Key', idemKey);
        res.setHeader('Idempotency-Replayed', 'true');
        res.status(200).json({ ok: true, data: existing, replayed: true });
        return;
      }
    }

    const order: PlacedOrderRecord = {
      id: orderId,
      household_key: householdKey,
      title: String(body.title || 'Verified Order').slice(0, 120),
      store_key: String(body.store_key || 'unknown'),
      stores: Array.isArray(body.stores) ? body.stores.map(String) : [],
      total: Number.isFinite(Number(body.total)) ? Number(body.total) : 0,
      saved: Number.isFinite(Number(body.saved)) ? Number(body.saved) : 0,
      item_count: Number.isFinite(Number(body.item_count)) ? Number(body.item_count) : 0,
      external_order_id: body.external_order_id ?? null,
      confirmed_via: body.confirmed_via ?? null,
      pincode: body.pincode ?? null,
      date: String(body.date || 'Today'),
      month_key: String(body.month_key || new Date().toLocaleString('en-US', { month: 'short' })),
      items: Array.isArray(body.items) ? body.items.slice(0, 100) : [],
      created_at: body.created_at || now,
    };

    await repo.appendOrderRecord(order);
    if (idemKey) {
      res.setHeader('Idempotency-Key', idemKey);
      res.setHeader('Idempotency-Replayed', 'false');
    }
    res.status(201).json({ ok: true, data: order });
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Order write failed' });
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(
    JSON.stringify({
      severity: 'INFO',
      service: 'catalog-search-service',
      port: PORT,
      emulatorHost: process.env.FIRESTORE_EMULATOR_HOST,
      adapterMode: process.env.ADAPTER_MODE || 'mock',
    })
  );
});
