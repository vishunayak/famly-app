import { MASTER_CATALOG } from '../catalog/masterCatalog';
import type { AdapterMode, AdapterSearchResult, CatalogItem, ItemType } from '../types';

export const CATALOG_COLLECTION = process.env.CATALOG_COLLECTION || 'catalog_items';
export const CACHE_COLLECTION = process.env.SEARCH_CACHE_COLLECTION || 'catalog_search_cache';
export const CACHE_TTL_SECONDS = Math.max(30, Number(process.env.CACHE_TTL_SECONDS || 1800));
const CATALOG_MEM_REFRESH_MS = 60_000;

interface CachedSearchEntry {
  cacheKey: string;
  type: ItemType;
  pincode: string;
  canonicalQuery: string;
  adapterMode: AdapterMode;
  platformResults: AdapterSearchResult[];
  cachedAt: string;
  expiresAt: string;
}

interface FirestoreLike {
  collection: (name: string) => {
    get: () => Promise<{ docs: Array<{ id: string; data: () => Record<string, unknown> }> }>;
    doc: (id: string) => {
      get: () => Promise<{ exists: boolean; data: () => Record<string, unknown> | undefined }>;
      set: (data: Record<string, unknown>) => Promise<unknown>;
      delete: () => Promise<unknown>;
    };
  };
}

let firestoreClient: FirestoreLike | null | undefined;
let cachedCatalog: { items: CatalogItem[]; loadedAt: number; source: 'firestore' | 'memory' } | null = null;
const memorySearchCache = new Map<string, CachedSearchEntry>();

export function getStoreMode(): 'firestore' | 'memory' {
  return process.env.DB_PROVIDER === 'firestore' ? 'firestore' : 'memory';
}

function getFirestore(): FirestoreLike | null {
  if (getStoreMode() !== 'firestore') return null;
  if (firestoreClient !== undefined) return firestoreClient;

  try {
    // Loaded dynamically so standalone in-memory tests remain zero-dependency.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Firestore } = require('@google-cloud/firestore') as {
      Firestore: new (opts: { projectId: string }) => FirestoreLike;
    };
    const projectId = process.env.GCP_PROJECT_ID || 'famly-app-2026';
    firestoreClient = new Firestore({ projectId });
    return firestoreClient;
  } catch (err) {
    console.warn('[catalog-search-service] Firestore unavailable, falling back to memory:', err);
    firestoreClient = null;
    return null;
  }
}

export function buildCacheKey(type: ItemType, pincode: string, query: string, mode: AdapterMode): string {
  const slug = query
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);
  const safePin = pincode.trim().replace(/[^a-zA-Z0-9]/g, '') || '560038';
  return `${mode}__${type}__${safePin}__${slug || 'item'}`;
}

export async function loadCatalogItems(): Promise<{ items: CatalogItem[]; source: 'firestore' | 'memory' }> {
  const now = Date.now();
  if (cachedCatalog && now - cachedCatalog.loadedAt < CATALOG_MEM_REFRESH_MS) {
    return { items: cachedCatalog.items, source: cachedCatalog.source };
  }

  const db = getFirestore();
  if (db) {
    try {
      const snap = await db.collection(CATALOG_COLLECTION).get();
      if (snap.docs.length > 0) {
        const items = snap.docs
          .map((d) => ({ ...(d.data() as unknown as CatalogItem), id: (d.data().id as string) || d.id }))
          .filter((it) => it && (it.type === 'medicine' || it.type === 'grocery') && Boolean(it.canonicalName));
        cachedCatalog = { items, loadedAt: now, source: 'firestore' };
        return { items, source: 'firestore' };
      }
    } catch (err) {
      console.warn('[catalog-search-service] Failed reading catalog_items from Firestore:', err);
    }
  }

  cachedCatalog = { items: MASTER_CATALOG, loadedAt: now, source: 'memory' };
  return { items: MASTER_CATALOG, source: 'memory' };
}

export function findCatalogItem(items: CatalogItem[], query: string, hintType?: ItemType): CatalogItem | undefined {
  const norm = query.trim().toLowerCase();
  if (!norm) return undefined;

  const exact = items.find(
    (item) =>
      (!hintType || item.type === hintType) &&
      (item.canonicalName.toLowerCase() === norm || item.aliases.some((a) => a.toLowerCase() === norm))
  );
  if (exact) return exact;

  let bestMatch: { item: CatalogItem; score: number } | null = null;
  for (const item of items) {
    if (hintType && item.type !== hintType) continue;
    for (const alias of [item.canonicalName.toLowerCase(), ...item.aliases.map((a) => a.toLowerCase())]) {
      if (norm.includes(alias) || alias.includes(norm)) {
        const score = alias.length;
        if (!bestMatch || score > bestMatch.score) {
          bestMatch = { item, score };
        }
      }
    }
  }
  return bestMatch?.item;
}

export async function getCachedSearch(
  type: ItemType,
  pincode: string,
  canonicalQuery: string,
  mode: AdapterMode
): Promise<{ entry: CachedSearchEntry; ageSeconds: number; source: 'firestore' | 'memory' } | null> {
  const key = buildCacheKey(type, pincode, canonicalQuery, mode);
  const now = Date.now();
  const db = getFirestore();

  if (db) {
    try {
      const doc = await db.collection(CACHE_COLLECTION).doc(key).get();
      if (doc.exists) {
        const data = doc.data() as unknown as CachedSearchEntry | undefined;
        if (data && data.expiresAt && new Date(data.expiresAt).getTime() > now) {
          const ageSeconds = Math.max(0, Math.round((now - new Date(data.cachedAt).getTime()) / 1000));
          return { entry: data, ageSeconds, source: 'firestore' };
        }
      }
      return null;
    } catch (err) {
      console.warn('[catalog-search-service] Firestore cache read error:', err);
    }
  }

  const mem = memorySearchCache.get(key);
  if (mem && new Date(mem.expiresAt).getTime() > now) {
    const ageSeconds = Math.max(0, Math.round((now - new Date(mem.cachedAt).getTime()) / 1000));
    return { entry: mem, ageSeconds, source: 'memory' };
  }
  return null;
}

export async function setCachedSearch(
  type: ItemType,
  pincode: string,
  canonicalQuery: string,
  mode: AdapterMode,
  platformResults: AdapterSearchResult[]
): Promise<void> {
  // Never poison cache with failed/degraded adapter results
  if (platformResults.some((r) => r.status === 'unavailable' || r.circuitState !== 'closed')) {
    return;
  }

  const key = buildCacheKey(type, pincode, canonicalQuery, mode);
  const cachedAt = new Date();
  const expiresAt = new Date(cachedAt.getTime() + CACHE_TTL_SECONDS * 1000);
  const entry: CachedSearchEntry = {
    cacheKey: key,
    type,
    pincode,
    canonicalQuery,
    adapterMode: mode,
    platformResults,
    cachedAt: cachedAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
  };

  memorySearchCache.set(key, entry);

  const db = getFirestore();
  if (db) {
    try {
      await db.collection(CACHE_COLLECTION).doc(key).set(entry as unknown as Record<string, unknown>);
    } catch (err) {
      console.warn('[catalog-search-service] Firestore cache write error:', err);
    }
  }
}

export async function clearSearchCache(): Promise<number> {
  let cleared = memorySearchCache.size;
  memorySearchCache.clear();
  cachedCatalog = null;

  const db = getFirestore();
  if (db) {
    try {
      const snap = await db.collection(CACHE_COLLECTION).get();
      await Promise.all(snap.docs.map((d) => db.collection(CACHE_COLLECTION).doc(d.id).delete()));
      cleared = snap.docs.length;
    } catch (err) {
      console.warn('[catalog-search-service] Firestore cache clear error:', err);
    }
  }
  return cleared;
}
