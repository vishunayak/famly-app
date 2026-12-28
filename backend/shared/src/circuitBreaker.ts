import { PLATFORMS_BY_CATEGORY } from './constants';
import type { CatalogRepository } from './repository';
import type { AdapterHealthRecord, ItemCategory, PincodeCluster, PlatformKey } from './types';

const FAILURE_THRESHOLD = Number(process.env.CIRCUIT_FAILURE_THRESHOLD || 3);
const BASE_BACKOFF_MS = Number(process.env.CIRCUIT_BASE_BACKOFF_MS || 30_000);
const MAX_BACKOFF_MS = Number(process.env.CIRCUIT_MAX_BACKOFF_MS || 15 * 60_000);

function buildDefault(platform: PlatformKey): AdapterHealthRecord {
  const categories: ItemCategory[] = [];
  if (PLATFORMS_BY_CATEGORY.medicine.includes(platform)) categories.push('medicine');
  if (PLATFORMS_BY_CATEGORY.grocery.includes(platform)) categories.push('grocery');
  return {
    platform,
    supported_categories: categories,
    state: 'closed',
    consecutive_failures: 0,
    last_status_code: null,
    last_error: null,
    degraded_until: null,
    last_success_at: null,
    last_synced_by_cluster: {},
    updated_at: new Date().toISOString(),
  };
}

/**
 * Firestore-persisted circuit breaker with exponential backoff:
 *  - After 3 consecutive failures (403/429/timeout/error), transitions adapter to `degraded`.
 *  - Exponential cooldown: 30s -> 60s -> 120s ... capped at 15 min.
 *  - Independent per platform so a degraded adapter never blocks the other 4.
 */
export class PersistentCircuitBreaker {
  constructor(private readonly repo: CatalogRepository) {}

  async canExecute(platform: PlatformKey): Promise<{ allowed: boolean; record: AdapterHealthRecord }> {
    const record = (await this.repo.getAdapterHealth(platform)) ?? buildDefault(platform);
    if (record.state === 'degraded' && record.degraded_until) {
      const untilMs = new Date(record.degraded_until).getTime();
      if (Date.now() < untilMs) {
        return { allowed: false, record };
      }
      // Cooldown expired: allow a half-open probe request.
      return { allowed: true, record };
    }
    return { allowed: true, record };
  }

  async recordSuccess(
    platform: PlatformKey,
    cluster: PincodeCluster,
    statusCode = 200
  ): Promise<AdapterHealthRecord> {
    const existing = (await this.repo.getAdapterHealth(platform)) ?? buildDefault(platform);
    const now = new Date().toISOString();
    const updated: AdapterHealthRecord = {
      ...existing,
      state: 'closed',
      consecutive_failures: 0,
      last_status_code: statusCode,
      last_error: null,
      degraded_until: null,
      last_success_at: now,
      last_synced_by_cluster: {
        ...existing.last_synced_by_cluster,
        [cluster]: now,
      },
      updated_at: now,
    };
    await this.repo.saveAdapterHealth(updated);
    return updated;
  }

  async recordFailure(
    platform: PlatformKey,
    errorMessage: string,
    statusCode: number | null = null
  ): Promise<AdapterHealthRecord> {
    const existing = (await this.repo.getAdapterHealth(platform)) ?? buildDefault(platform);
    const now = Date.now();
    const failures = existing.consecutive_failures + 1;
    const isDegraded = failures >= FAILURE_THRESHOLD;
    const exponent = Math.max(0, failures - FAILURE_THRESHOLD);
    const backoffMs = Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * Math.pow(2, exponent));

    const updated: AdapterHealthRecord = {
      ...existing,
      state: isDegraded ? 'degraded' : 'closed',
      consecutive_failures: failures,
      last_status_code: statusCode,
      last_error: errorMessage.slice(0, 300),
      degraded_until: isDegraded ? new Date(now + backoffMs).toISOString() : null,
      updated_at: new Date(now).toISOString(),
    };
    await this.repo.saveAdapterHealth(updated);
    return updated;
  }

  async reset(platform: PlatformKey): Promise<void> {
    await this.repo.saveAdapterHealth(buildDefault(platform));
  }
}
