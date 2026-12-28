import {
  AdapterHttpError,
  isSimulatedFailure,
  type SyncAdapter,
  type SyncFetchResult,
} from './base';
import type { AdapterMode, CatalogItemRecord, PincodeCluster } from '../../../shared/src';

export class AmazonPharmacySyncAdapter implements SyncAdapter {
  readonly platform = 'amazon_pharmacy' as const;
  readonly supportedCategory = 'medicine' as const;

  async fetchOffer(
    item: CatalogItemRecord,
    _pincode: string,
    cluster: PincodeCluster,
    mode: AdapterMode
  ): Promise<SyncFetchResult> {
    if (isSimulatedFailure(this.platform)) {
      throw new AdapterHttpError('Simulated 403 block from amazon_pharmacy', 403);
    }
    if (mode === 'live') {
      throw new AdapterHttpError('Live public fetcher not enabled for amazon_pharmacy; use ADAPTER_MODE=mock', 503);
    }
    return {
      statusCode: 200,
      storeUrl: `https://www.amazon.in/s?k=${encodeURIComponent(item.canonical_name)}`,
      packLabel: item.pack_size,
      availableQty: null,
      maxOrderQty: null,
      lastSeenPrice: null,
      mrpPrice: null,
      inStock: null,
      etaLabel: cluster === 'blr-east' ? 'Tomorrow' : '2–3 days (courier)',
    };
  }
}
