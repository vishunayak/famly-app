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

/**
 * Storage-agnostic repository interface so search & sync services
 * remain cleanly decoupled from Firestore SDK internals.
 */
export interface CatalogRepository {
  // Catalog items
  listCatalogItems(category?: ItemCategory): Promise<CatalogItemRecord[]>;
  getCatalogItemById(id: string): Promise<CatalogItemRecord | null>;
  upsertCatalogItem(item: CatalogItemRecord): Promise<void>;

  // Platform offers per PIN-code cluster
  listOffersForItem(itemId: string, cluster: PincodeCluster): Promise<CatalogOfferRecord[]>;
  listOffersByCluster(cluster: PincodeCluster): Promise<CatalogOfferRecord[]>;
  upsertOffer(offer: CatalogOfferRecord): Promise<void>;
  deleteOffer(offerId: string): Promise<void>;

  // Per-cluster platform serviceability (source of truth for sync & search)
  getServiceability(platform: PlatformKey, cluster: PincodeCluster): Promise<PlatformServiceabilityRecord | null>;
  listServiceabilityByCluster(cluster: PincodeCluster): Promise<PlatformServiceabilityRecord[]>;
  saveServiceability(record: PlatformServiceabilityRecord): Promise<void>;

  // Per-PIN 30-day TTL serviceability (`pincode_serviceability`)
  getPincodeServiceability(platform: PlatformKey, pincode: string): Promise<PincodeServiceabilityRecord | null>;
  listPincodeServiceability(pincode: string): Promise<PincodeServiceabilityRecord[]>;
  savePincodeServiceability(record: PincodeServiceabilityRecord): Promise<void>;

  // Adapter circuit-breaker health
  getAdapterHealth(platform: PlatformKey): Promise<AdapterHealthRecord | null>;
  listAdapterHealth(): Promise<AdapterHealthRecord[]>;
  saveAdapterHealth(record: AdapterHealthRecord): Promise<void>;

  // Discovery queue for missing user-searched items
  enqueueDiscovery(input: {
    rawQuery: string;
    normalizedQuery: string;
    categoryHint: ItemCategory;
    pincode: string;
    pincodeCluster: PincodeCluster | null;
  }): Promise<DiscoveryQueueRecord>;
  listDiscoveryQueue(status?: DiscoveryQueueRecord['status']): Promise<DiscoveryQueueRecord[]>;

  // Append-only real observation history (for evidence-based store ranking)
  appendPriceHistory(record: PriceHistoryRecord): Promise<void>;
  listPriceHistoryForItem(
    itemId: string,
    cluster: PincodeCluster,
    maxSamples?: number
  ): Promise<PriceHistoryRecord[]>;
  listAllPriceHistory(maxSamples?: number): Promise<PriceHistoryRecord[]>;

  // First-class tracked PIN registry
  upsertPincode(record: PincodeRecord): Promise<void>;
  getPincode(pincode: string): Promise<PincodeRecord | null>;
  listPincodes(): Promise<PincodeRecord[]>;

  // Persisted active cart & placed orders
  getActiveCart(householdKey: string): Promise<ActiveCartRecord | null>;
  saveActiveCart(record: ActiveCartRecord): Promise<void>;
  appendOrderRecord(order: PlacedOrderRecord): Promise<void>;
  listOrderRecords(householdKey: string): Promise<PlacedOrderRecord[]>;
}
