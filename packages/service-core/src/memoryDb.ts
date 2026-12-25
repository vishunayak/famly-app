import type { DatabasePort } from './ports';

/**
 * Cloud-agnostic In-Memory implementation of DatabasePort.
 * Used for local dev & tests with zero external setup.
 * Swap to FirestoreDatabaseAdapter or PostgresDatabaseAdapter via DB_PROVIDER.
 */
export class InMemoryDatabaseAdapter<T extends { id: string }> implements DatabasePort<T> {
  private collections = new Map<string, Map<string, T>>();

  private getCollection(collection: string): Map<string, T> {
    if (!this.collections.has(collection)) {
      this.collections.set(collection, new Map<string, T>());
    }
    return this.collections.get(collection)!;
  }

  async getById(collection: string, id: string): Promise<T | null> {
    return this.getCollection(collection).get(id) ?? null;
  }

  async list(collection: string, filter?: Record<string, unknown>): Promise<T[]> {
    const items = Array.from(this.getCollection(collection).values());
    if (!filter) return items;
    return items.filter((item) => {
      const rec = item as Record<string, unknown>;
      return Object.entries(filter).every(([k, v]) => rec[k] === v);
    });
  }

  async put(collection: string, item: T): Promise<T> {
    this.getCollection(collection).set(item.id, item);
    return item;
  }

  async delete(collection: string, id: string): Promise<boolean> {
    return this.getCollection(collection).delete(id);
  }
}
