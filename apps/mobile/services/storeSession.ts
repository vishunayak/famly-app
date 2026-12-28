import type { CatalogPlatformKey } from './catalogApi';

export type AmazonSubStoreScope = 'nowstore' | 'fresh' | 'standard';

export interface StoreSessionState {
  platform: CatalogPlatformKey;
  connected: boolean;
  loggedIn: boolean;
  activePin: string | null;
  subStoreScope: AmazonSubStoreScope | null;
  lastVerifiedAt: string | null;
}

const memorySessions = new Map<CatalogPlatformKey, StoreSessionState>();

const STORAGE_KEY = 'famly_store_sessions_v1';

function readWebStorage(): Record<string, StoreSessionState> | null {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw) as Record<string, StoreSessionState>;
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
  return null;
}

function writeWebStorage(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      const obj: Record<string, StoreSessionState> = {};
      memorySessions.forEach((v, k) => {
        obj[k] = v;
      });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(obj));
    }
  } catch {
    // Ignore storage write errors
  }
}

function hydrate(): void {
  if (memorySessions.size > 0) return;
  const saved = readWebStorage();
  if (!saved) return;
  Object.entries(saved).forEach(([k, v]) => {
    memorySessions.set(k as CatalogPlatformKey, v);
  });
}

export function getStoreSession(platform: CatalogPlatformKey): StoreSessionState {
  hydrate();
  return (
    memorySessions.get(platform) || {
      platform,
      connected: false,
      loggedIn: false,
      activePin: null,
      subStoreScope: null,
      lastVerifiedAt: null,
    }
  );
}

export function updateStoreSession(
  platform: CatalogPlatformKey,
  patch: Partial<StoreSessionState>
): StoreSessionState {
  const prev = getStoreSession(platform);
  const next: StoreSessionState = {
    ...prev,
    ...patch,
    platform,
    lastVerifiedAt: patch.lastVerifiedAt ?? new Date().toISOString(),
  };
  memorySessions.set(platform, next);
  writeWebStorage();
  return next;
}

export function resetStoreSession(platform: CatalogPlatformKey): void {
  memorySessions.delete(platform);
  writeWebStorage();
}

export function getAmazonScopeLabel(scope: AmazonSubStoreScope | null | undefined): string {
  if (scope === 'nowstore') return 'Amazon · Now';
  if (scope === 'fresh') return 'Amazon · Fresh';
  return 'Amazon';
}

export function buildAmazonSearchUrl(query: string, scope: AmazonSubStoreScope): string {
  const q = encodeURIComponent(query.trim() || 'essentials');
  if (scope === 'nowstore') return `https://www.amazon.in/s?k=${q}&i=nowstore`;
  if (scope === 'fresh') return `https://www.amazon.in/s?k=${q}&i=fresh`;
  return `https://www.amazon.in/s?k=${q}`;
}

export function getNextAmazonFallbackScope(
  current: AmazonSubStoreScope
): AmazonSubStoreScope | null {
  if (current === 'nowstore') return 'fresh';
  if (current === 'fresh') return 'standard';
  return null;
}

/**
 * Computes how many real matched packs fulfill the requested quantity (e.g., 2 kg with 500g -> 4 packs).
 */
export function computeRealPackCount(
  requestedQty: string,
  matchedPack: string | null | undefined
): { qty: number; note: string | null } {
  const parse = (raw: string | null | undefined): { value: number; unit: 'g' | 'ml' | 'count' } | null => {
    if (!raw) return null;
    const m = raw.toLowerCase().match(/(\d+(?:\.\d+)?)\s*(kg|g|gm|gms|ml|l|ltr)\b/);
    if (!m) return null;
    const val = Number(m[1]);
    if (!Number.isFinite(val) || val <= 0) return null;
    const u = m[2];
    if (u === 'kg') return { value: val * 1000, unit: 'g' };
    if (u.startsWith('g')) return { value: val, unit: 'g' };
    if (u === 'l' || u === 'ltr') return { value: val * 1000, unit: 'ml' };
    if (u === 'ml') return { value: val, unit: 'ml' };
    return null;
  };
  const req = parse(requestedQty);
  const pack = parse(matchedPack);
  if (!req || !pack || req.unit !== pack.unit || pack.value <= 0) {
    return { qty: 1, note: matchedPack || null };
  }
  const qty = Math.max(1, Math.ceil(req.value / pack.value));
  if (qty === 1) return { qty: 1, note: matchedPack || null };
  const total = qty * pack.value;
  const totalLabel =
    total >= 1000
      ? `${Number((total / 1000).toFixed(2))} ${req.unit === 'g' ? 'kg' : 'L'}`
      : `${Math.round(total)}${req.unit}`;
  return {
    qty,
    note: `${qty} × ${matchedPack} = ${totalLabel}`,
  };
}
