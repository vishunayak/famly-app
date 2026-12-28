import {
  buildInitialServiceabilityRecords,
  buildProbeUrl,
  getEmulatorFirestore,
  FirestoreCatalogRepository,
  isRecheckExpired,
  PersistentCircuitBreaker,
  resolvePincodeCluster,
  SUPPORTED_PINCODES,
  type AdapterMode,
  type ItemCategory,
  type PincodeCluster,
  type PlatformKey,
  type PlatformServiceabilityRecord,
} from '../../shared/src';
import { AdapterHttpError, randomJitterMs, sleep } from './adapters/base';
import { getSyncAdaptersByCategory } from './adapters';

export interface SyncPlatformSummary {
  platform: PlatformKey;
  syncedOffers: number;
  skippedNotServiceable: number;
  failedOffers: number;
  skippedByCircuit: number;
  circuitState: 'closed' | 'degraded';
}

export interface SyncRunSummary {
  mode: AdapterMode;
  category: ItemCategory | 'all';
  pincodes: string[];
  totalOffersSynced: number;
  totalSkippedNotServiceable: number;
  platforms: SyncPlatformSummary[];
  durationMs: number;
}

function getSyncPincodes(): string[] {
  const raw = process.env.SYNC_PINCODES;
  if (!raw || !raw.trim()) return SUPPORTED_PINCODES;
  return raw
    .split(',')
    .map((p) => p.trim())
    .filter((p) => resolvePincodeCluster(p) !== null);
}

function getAdapterMode(): AdapterMode {
  return process.env.ADAPTER_MODE === 'live' ? 'live' : 'mock';
}

/**
 * Honest unauthenticated public HTTP probe (never bypasses CAPTCHA/login/WAF).
 * Returns observed HTTP status and whether a bot wall blocked server-side inspection.
 */
async function probePublicReachability(platform: PlatformKey): Promise<{
  httpStatus: number | null;
  blocked: boolean;
}> {
  const url = buildProbeUrl(platform);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: ctrl.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-IN,en;q=0.9',
      },
    });
    const text = await res.text();
    const blocked =
      res.status === 403 ||
      res.status === 429 ||
      res.status === 202 ||
      /captcha|robot check|cf-challenge|verify you are human|access denied/i.test(text);
    return { httpStatus: res.status, blocked };
  } catch {
    return { httpStatus: null, blocked: true };
  } finally {
    clearTimeout(timer);
  }
}

async function resolveOrSeedServiceability(
  repo: FirestoreCatalogRepository,
  platform: PlatformKey,
  pincode: string,
  cluster: PincodeCluster
): Promise<PlatformServiceabilityRecord> {
  const existing = await repo.getServiceability(platform, cluster);
  if (existing) {
    if (process.env.PROBE_LIVE_URLS === 'true') {
      const probe = await probePublicReachability(platform);
      const updated: PlatformServiceabilityRecord = {
        ...existing,
        http_status: probe.httpStatus,
        note: probe.blocked
          ? `Server-side HTTP probe blocked (${probe.httpStatus ?? 'timeout'}); keeping ${existing.verification_source} status.`
          : `Public storefront reachable (HTTP ${probe.httpStatus}).`,
        last_checked_at: new Date().toISOString(),
      };
      await repo.saveServiceability(updated);
      return updated;
    }
    return existing;
  }

  const defaults = buildInitialServiceabilityRecords();
  const matched =
    defaults.find((r) => r.platform === platform && r.pincode_cluster === cluster) ?? {
      id: `${platform}__${cluster}`,
      platform,
      pincode_cluster: cluster,
      pincode,
      status: 'unverified_blocked' as const,
      verification_source: 'cluster_default' as const,
      eta_label: null,
      http_status: null,
      note: 'No verified serviceability record yet.',
      last_checked_at: new Date().toISOString(),
    };
  await repo.saveServiceability(matched);
  return matched;
}

/**
 * Runs catalog sync across all 6 independent platform adapters using Promise.allSettled(),
 * strictly respecting Firestore `platform_serviceability` per PIN cluster (never creates
 * fake offers for non-serviceable clusters like Zepto in 560066 or dark stores in 576106).
 */
export async function runCatalogSync(options: {
  category?: ItemCategory;
  pincodes?: string[];
  applyJitter?: boolean;
} = {}): Promise<SyncRunSummary> {
  const startedAt = Date.now();
  const mode = getAdapterMode();
  const pincodes = (options.pincodes && options.pincodes.length > 0 ? options.pincodes : getSyncPincodes())
    .filter((p) => resolvePincodeCluster(p) !== null);
  const applyJitter = options.applyJitter !== false;

  const db = getEmulatorFirestore();
  const repo = new FirestoreCatalogRepository(db);
  const breaker = new PersistentCircuitBreaker(repo);
  const adapters = getSyncAdaptersByCategory(options.category);
  const items = await repo.listCatalogItems(options.category);

  const settled = await Promise.allSettled(
    adapters.map(async (adapter): Promise<SyncPlatformSummary> => {
      const catItems = items.filter((it) => it.category === adapter.supportedCategory);
      let syncedOffers = 0;
      let skippedNotServiceable = 0;
      let failedOffers = 0;
      let skippedByCircuit = 0;
      let finalState: 'closed' | 'degraded' = 'closed';

      for (const pincode of pincodes) {
        const cluster = resolvePincodeCluster(pincode);
        if (!cluster) continue;

        // Check 30-day TTL in `pincode_serviceability` first
        const pinRec = await repo.getPincodeServiceability(adapter.platform, pincode);
        if (pinRec && pinRec.serviceable === false) {
          const ttlExpired = isRecheckExpired(pinRec.recheckAfter);
          const allowRecheck = ttlExpired && (pinRec.activeUserCount ?? 0) > 0;
          if (!allowRecheck) {
            skippedNotServiceable += catItems.length;
            continue;
          }
        }

        const serv = await resolveOrSeedServiceability(repo, adapter.platform, pincode, cluster);
        if (serv.status !== 'serviceable' && !(pinRec?.serviceable === false && isRecheckExpired(pinRec?.recheckAfter) && (pinRec?.activeUserCount ?? 0) > 0)) {
          skippedNotServiceable += catItems.length;
          // Only delete stale offers when explicitly confirmed not_serviceable
          if (serv.status === 'not_serviceable') {
            for (const item of catItems) {
              await repo.deleteOffer(`${item.id}__${adapter.platform}__${cluster}`).catch(() => undefined);
            }
          }
          continue;
        }

        for (let i = 0; i < catItems.length; i += 1) {
          const item = catItems[i];
          const gate = await breaker.canExecute(adapter.platform);
          if (!gate.allowed) {
            skippedByCircuit += 1;
            finalState = 'degraded';
            continue;
          }

          if (applyJitter && (i > 0 || syncedOffers > 0 || failedOffers > 0)) {
            await sleep(randomJitterMs());
          }

          try {
            const existingOffers = await repo.listOffersForItem(item.id, cluster);
            const existingOffer = existingOffers.find((o) => o.platform === adapter.platform);
            if (existingOffer && existingOffer.freshness_source === 'webview_snapshot') {
              // Preserve real on-device WebView-captured price & stock; never overwrite with sync placeholder.
              const health = await breaker.recordSuccess(adapter.platform, cluster, 200);
              finalState = health.state;
              syncedOffers += 1;
              continue;
            }
            const res = await adapter.fetchOffer(item, pincode, cluster, mode);
            const now = new Date().toISOString();
            await repo.upsertOffer({
              id: `${item.id}__${adapter.platform}__${cluster}`,
              item_id: item.id,
              platform: adapter.platform,
              pincode,
              pincode_cluster: cluster,
              store_url: res.storeUrl,
              pack_label: res.packLabel || item.pack_size,
              available_qty: res.availableQty ?? null,
              max_order_qty: res.maxOrderQty ?? null,
              last_seen_price: res.lastSeenPrice,
              mrp_price: res.mrpPrice,
              in_stock: res.inStock,
              eta_label: serv.eta_label || res.etaLabel,
              freshness_source: 'sync_worker',
              last_synced_at: now,
            });
            const health = await breaker.recordSuccess(adapter.platform, cluster, res.statusCode);
            finalState = health.state;
            syncedOffers += 1;
          } catch (err) {
            const statusCode = err instanceof AdapterHttpError ? err.statusCode : 500;
            const msg = err instanceof Error ? err.message : String(err);
            const health = await breaker.recordFailure(adapter.platform, msg, statusCode);
            finalState = health.state;
            failedOffers += 1;
          }
        }
      }

      return {
        platform: adapter.platform,
        syncedOffers,
        skippedNotServiceable,
        failedOffers,
        skippedByCircuit,
        circuitState: finalState,
      };
    })
  );

  const platformSummaries: SyncPlatformSummary[] = settled.map((entry, idx) => {
    if (entry.status === 'fulfilled') return entry.value;
    return {
      platform: adapters[idx].platform,
      syncedOffers: 0,
      skippedNotServiceable: 0,
      failedOffers: 1,
      skippedByCircuit: 0,
      circuitState: 'degraded',
    };
  });

  return {
    mode,
    category: options.category || 'all',
    pincodes,
    totalOffersSynced: platformSummaries.reduce((acc, s) => acc + s.syncedOffers, 0),
    totalSkippedNotServiceable: platformSummaries.reduce((acc, s) => acc + s.skippedNotServiceable, 0),
    platforms: platformSummaries,
    durationMs: Date.now() - startedAt,
  };
}
