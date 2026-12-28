import type { Firestore } from 'firebase-admin/firestore';
import { ALL_PLATFORMS, COLLECTIONS, PLATFORMS_BY_CATEGORY } from './constants';
import type { CatalogRepository } from './repository';
import type {
  AdapterHealthRecord,
  CatalogItemRecord,
  CatalogOfferRecord,
  DiscoveryQueueRecord,
  ItemCategory,
  PincodeCluster,
  PlatformKey,
  PlatformServiceabilityRecord,
  PincodeServiceabilityRecord,
  PriceHistoryRecord,
  PincodeRecord,
  ActiveCartRecord,
  PlacedOrderRecord,
} from './types';

function slugify(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);
}

function defaultHealthRecord(platform: PlatformKey): AdapterHealthRecord {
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

export class FirestoreCatalogRepository implements CatalogRepository {
  constructor(private readonly db: Firestore) {}

  async listCatalogItems(category?: ItemCategory): Promise<CatalogItemRecord[]> {
    const col = this.db.collection(COLLECTIONS.CATALOG_ITEMS);
    const snap = category
      ? await col.where('category', '==', category).get()
      : await col.get();
    return snap.docs.map((d) => ({ ...(d.data() as CatalogItemRecord), id: d.id }));
  }

  async getCatalogItemById(id: string): Promise<CatalogItemRecord | null> {
    const doc = await this.db.collection(COLLECTIONS.CATALOG_ITEMS).doc(id).get();
    if (!doc.exists) return null;
    return { ...(doc.data() as CatalogItemRecord), id: doc.id };
  }

  async upsertCatalogItem(item: CatalogItemRecord): Promise<void> {
    await this.db
      .collection(COLLECTIONS.CATALOG_ITEMS)
      .doc(item.id)
      .set(item, { merge: true });
  }

  async listOffersForItem(itemId: string, cluster: PincodeCluster): Promise<CatalogOfferRecord[]> {
    const snap = await this.db
      .collection(COLLECTIONS.CATALOG_OFFERS)
      .where('item_id', '==', itemId)
      .where('pincode_cluster', '==', cluster)
      .get();
    return snap.docs.map((d) => ({ ...(d.data() as CatalogOfferRecord), id: d.id }));
  }

  async listOffersByCluster(cluster: PincodeCluster): Promise<CatalogOfferRecord[]> {
    const snap = await this.db
      .collection(COLLECTIONS.CATALOG_OFFERS)
      .where('pincode_cluster', '==', cluster)
      .get();
    return snap.docs.map((d) => ({ ...(d.data() as CatalogOfferRecord), id: d.id }));
  }

  async upsertOffer(offer: CatalogOfferRecord): Promise<void> {
    await this.db
      .collection(COLLECTIONS.CATALOG_OFFERS)
      .doc(offer.id)
      .set(offer, { merge: true });
  }

  async deleteOffer(offerId: string): Promise<void> {
    await this.db.collection(COLLECTIONS.CATALOG_OFFERS).doc(offerId).delete();
  }

  async getServiceability(
    platform: PlatformKey,
    cluster: PincodeCluster
  ): Promise<PlatformServiceabilityRecord | null> {
    const id = `${platform}__${cluster}`;
    const doc = await this.db.collection(COLLECTIONS.PLATFORM_SERVICEABILITY).doc(id).get();
    if (!doc.exists) return null;
    return doc.data() as PlatformServiceabilityRecord;
  }

  async listServiceabilityByCluster(cluster: PincodeCluster): Promise<PlatformServiceabilityRecord[]> {
    const snap = await this.db
      .collection(COLLECTIONS.PLATFORM_SERVICEABILITY)
      .where('pincode_cluster', '==', cluster)
      .get();
    return snap.docs.map((d) => d.data() as PlatformServiceabilityRecord);
  }

  async saveServiceability(record: PlatformServiceabilityRecord): Promise<void> {
    await this.db
      .collection(COLLECTIONS.PLATFORM_SERVICEABILITY)
      .doc(record.id)
      .set(record, { merge: true });
  }

  async getPincodeServiceability(
    platform: PlatformKey,
    pincode: string
  ): Promise<PincodeServiceabilityRecord | null> {
    const id = `${platform}__${String(pincode).trim()}`;
    const doc = await this.db.collection(COLLECTIONS.PINCODE_SERVICEABILITY).doc(id).get();
    if (!doc.exists) return null;
    return doc.data() as PincodeServiceabilityRecord;
  }

  async listPincodeServiceability(pincode: string): Promise<PincodeServiceabilityRecord[]> {
    const snap = await this.db
      .collection(COLLECTIONS.PINCODE_SERVICEABILITY)
      .where('pincode', '==', String(pincode).trim())
      .get();
    return snap.docs.map((d) => d.data() as PincodeServiceabilityRecord);
  }

  async savePincodeServiceability(record: PincodeServiceabilityRecord): Promise<void> {
    await this.db
      .collection(COLLECTIONS.PINCODE_SERVICEABILITY)
      .doc(record.id)
      .set(record, { merge: true });
  }

  async getAdapterHealth(platform: PlatformKey): Promise<AdapterHealthRecord | null> {
    const doc = await this.db.collection(COLLECTIONS.ADAPTER_HEALTH).doc(platform).get();
    if (!doc.exists) return null;
    return doc.data() as AdapterHealthRecord;
  }

  async listAdapterHealth(): Promise<AdapterHealthRecord[]> {
    const snap = await this.db.collection(COLLECTIONS.ADAPTER_HEALTH).get();
    const map = new Map<PlatformKey, AdapterHealthRecord>();
    for (const doc of snap.docs) {
      const data = doc.data() as AdapterHealthRecord;
      map.set(data.platform || (doc.id as PlatformKey), data);
    }
    return ALL_PLATFORMS.map((p) => map.get(p) ?? defaultHealthRecord(p));
  }

  async saveAdapterHealth(record: AdapterHealthRecord): Promise<void> {
    await this.db
      .collection(COLLECTIONS.ADAPTER_HEALTH)
      .doc(record.platform)
      .set(record, { merge: true });
  }

  async enqueueDiscovery(input: {
    rawQuery: string;
    normalizedQuery: string;
    categoryHint: ItemCategory;
    pincode: string;
    pincodeCluster: PincodeCluster | null;
  }): Promise<DiscoveryQueueRecord> {
    const id = `${input.categoryHint}__${input.pincode}__${slugify(input.normalizedQuery) || 'unknown'}`;
    const ref = this.db.collection(COLLECTIONS.DISCOVERY_QUEUE).doc(id);
    const existing = await ref.get();
    const now = new Date().toISOString();

    if (existing.exists) {
      const prev = existing.data() as DiscoveryQueueRecord;
      const updated: DiscoveryQueueRecord = {
        ...prev,
        raw_query: input.rawQuery,
        requested_count: (prev.requested_count || 1) + 1,
        last_seen_at: now,
      };
      await ref.set(updated, { merge: true });
      return updated;
    }

    const created: DiscoveryQueueRecord = {
      id,
      raw_query: input.rawQuery,
      normalized_query: input.normalizedQuery,
      category_hint: input.categoryHint,
      pincode: input.pincode,
      pincode_cluster: input.pincodeCluster,
      requested_count: 1,
      status: 'pending',
      first_seen_at: now,
      last_seen_at: now,
    };
    await ref.set(created);
    return created;
  }

  async listDiscoveryQueue(status?: DiscoveryQueueRecord['status']): Promise<DiscoveryQueueRecord[]> {
    const col = this.db.collection(COLLECTIONS.DISCOVERY_QUEUE);
    const snap = status ? await col.where('status', '==', status).get() : await col.get();
    return snap.docs.map((d) => ({ ...(d.data() as DiscoveryQueueRecord), id: d.id }));
  }

  async appendPriceHistory(record: PriceHistoryRecord): Promise<void> {
    await this.db.collection(COLLECTIONS.PRICE_HISTORY).doc(record.id).set(record);
  }

  async listPriceHistoryForItem(
    itemId: string,
    cluster: PincodeCluster,
    maxSamples = 50
  ): Promise<PriceHistoryRecord[]> {
    const snap = await this.db
      .collection(COLLECTIONS.PRICE_HISTORY)
      .where('item_id', '==', itemId)
      .where('pincode_cluster', '==', cluster)
      .get();
    return snap.docs
      .map((d) => ({ ...(d.data() as PriceHistoryRecord), id: d.id }))
      .sort((a, b) => Date.parse(b.observed_at) - Date.parse(a.observed_at))
      .slice(0, maxSamples);
  }

  async listAllPriceHistory(maxSamples = 50): Promise<PriceHistoryRecord[]> {
    const snap = await this.db.collection(COLLECTIONS.PRICE_HISTORY).get();
    return snap.docs
      .map((d) => ({ ...(d.data() as PriceHistoryRecord), id: d.id }))
      .sort((a, b) => Date.parse(b.observed_at) - Date.parse(a.observed_at))
      .slice(0, maxSamples);
  }

  async upsertPincode(record: PincodeRecord): Promise<void> {
    await this.db.collection(COLLECTIONS.PINCODES).doc(record.pincode).set(record, { merge: true });
  }

  async getPincode(pincode: string): Promise<PincodeRecord | null> {
    const doc = await this.db.collection(COLLECTIONS.PINCODES).doc(String(pincode).trim()).get();
    if (!doc.exists) return null;
    return doc.data() as PincodeRecord;
  }

  async listPincodes(): Promise<PincodeRecord[]> {
    const snap = await this.db.collection(COLLECTIONS.PINCODES).get();
    return snap.docs
      .map((d) => d.data() as PincodeRecord)
      .sort((a, b) => Date.parse(b.last_active_at || '') - Date.parse(a.last_active_at || ''));
  }

  async getActiveCart(householdKey: string): Promise<ActiveCartRecord | null> {
    const doc = await this.db.collection(COLLECTIONS.ACTIVE_CARTS).doc(householdKey).get();
    if (!doc.exists) return null;
    return doc.data() as ActiveCartRecord;
  }

  async saveActiveCart(record: ActiveCartRecord): Promise<void> {
    await this.db.collection(COLLECTIONS.ACTIVE_CARTS).doc(record.household_key).set(record);
  }

  async appendOrderRecord(order: PlacedOrderRecord): Promise<void> {
    await this.db.collection(COLLECTIONS.ORDER_RECORDS).doc(order.id).set(order);
  }

  async listOrderRecords(householdKey: string): Promise<PlacedOrderRecord[]> {
    const snap = await this.db
      .collection(COLLECTIONS.ORDER_RECORDS)
      .where('household_key', '==', householdKey)
      .get();
    return snap.docs
      .map((d) => ({ ...(d.data() as PlacedOrderRecord), id: d.id }))
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  }
}
