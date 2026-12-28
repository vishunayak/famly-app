import type {
  AdapterSearchOptions,
  AdapterSearchResult,
  CircuitState,
  CircuitStatusSnapshot,
  ItemType,
  PlatformAdapter,
  PlatformKey,
  PlatformProductMatch,
} from '../types';

const FAILURE_THRESHOLD = 3;
const DEGRADED_WINDOW_MS = 30_000;

function isSimulatedFailure(platform: PlatformKey): boolean {
  const raw = process.env.SIMULATE_FAILURE || '';
  if (!raw.trim()) return false;
  return raw
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
    .includes(platform.toLowerCase());
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

/**
 * Isolated base adapter with:
 * - Per-adapter timeout (bulkhead)
 * - In-memory circuit breaker (3 consecutive failures -> degraded for 30s)
 * - Graceful fallbackSearchUrl on outage or missing item
 * - SIMULATE_FAILURE=<platform> test hook
 */
export abstract class BasePlatformAdapter implements PlatformAdapter {
  abstract readonly key: PlatformKey;
  abstract readonly supportedTypes: ItemType[];
  abstract buildFallbackSearchUrl(query: string): string;
  protected abstract fetchMock(query: string, pincode: string, options: AdapterSearchOptions): Promise<PlatformProductMatch[]>;
  protected abstract fetchLive(query: string, pincode: string, options: AdapterSearchOptions): Promise<PlatformProductMatch[]>;

  private consecutiveFailures = 0;
  private degradedUntilMs: number | null = null;
  private lastError: string | null = null;

  private getState(now = Date.now()): CircuitState {
    if (this.degradedUntilMs !== null) {
      if (now < this.degradedUntilMs) {
        return 'degraded';
      }
      // Cooldown expired — move to closed (half-open recovery on next call)
      this.degradedUntilMs = null;
      this.consecutiveFailures = 0;
      this.lastError = null;
    }
    return this.consecutiveFailures >= FAILURE_THRESHOLD ? 'open' : 'closed';
  }

  getCircuitStatus(): CircuitStatusSnapshot {
    const state = this.getState();
    return {
      platform: this.key,
      supportedTypes: this.supportedTypes,
      state,
      consecutiveFailures: this.consecutiveFailures,
      degradedUntil: this.degradedUntilMs ? new Date(this.degradedUntilMs).toISOString() : null,
      lastError: this.lastError,
    };
  }

  resetCircuit(): void {
    this.consecutiveFailures = 0;
    this.degradedUntilMs = null;
    this.lastError = null;
  }

  private recordSuccess(): void {
    this.consecutiveFailures = 0;
    this.degradedUntilMs = null;
    this.lastError = null;
  }

  private recordFailure(message: string): void {
    this.consecutiveFailures += 1;
    this.lastError = message;
    if (this.consecutiveFailures >= FAILURE_THRESHOLD) {
      this.degradedUntilMs = Date.now() + DEGRADED_WINDOW_MS;
    }
  }

  async search(query: string, pincode: string, options: AdapterSearchOptions): Promise<AdapterSearchResult> {
    const start = Date.now();
    const fallbackSearchUrl = this.buildFallbackSearchUrl(query);
    const currentState = this.getState(start);

    // Fast-fail when circuit breaker is degraded
    if (currentState === 'degraded' || currentState === 'open') {
      return {
        platform: this.key,
        status: 'unavailable',
        items: [],
        latencyMs: Date.now() - start,
        fallbackSearchUrl,
        circuitState: currentState,
        error: `Circuit ${currentState} for ${this.key} (${this.lastError || 'recent failures'})`,
      };
    }

    try {
      const work = async () => {
        if (isSimulatedFailure(this.key)) {
          throw new Error(`Simulated platform outage for ${this.key}`);
        }
        return options.mode === 'live'
          ? await this.fetchLive(query, pincode, options)
          : await this.fetchMock(query, pincode, options);
      };

      const items = await withTimeout(work(), options.timeoutMs, this.key);
      this.recordSuccess();

      return {
        platform: this.key,
        status: items.length > 0 ? 'ok' : 'empty',
        items,
        latencyMs: Date.now() - start,
        fallbackSearchUrl,
        circuitState: this.getState(),
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.recordFailure(message);
      return {
        platform: this.key,
        status: 'unavailable',
        items: [],
        latencyMs: Date.now() - start,
        fallbackSearchUrl,
        circuitState: this.getState(),
        error: message,
      };
    }
  }
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
