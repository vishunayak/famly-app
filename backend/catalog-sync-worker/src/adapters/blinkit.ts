import {
  AdapterHttpError,
  BASE_MOCK_PRICES,
  isSimulatedFailure,
  type SyncAdapter,
  type SyncFetchResult,
} from './base';
import type { AdapterMode, CatalogItemRecord, PincodeCluster } from '../../../shared/src';

export class BlinkitSyncAdapter implements SyncAdapter {
  readonly platform = 'blinkit' as const;
  readonly supportedCategory = 'grocery' as const;

  async fetchOffer(
    item: CatalogItemRecord,
    _pincode: string,
    cluster: PincodeCluster,
    mode: AdapterMode
  ): Promise<SyncFetchResult> {
    if (isSimulatedFailure(this.platform)) {
      throw new AdapterHttpError('Simulated 429 rate-limit from blinkit', 429);
    }
    if (mode === 'live') {
      throw new AdapterHttpError('Live public fetcher not enabled for blinkit; use ADAPTER_MODE=mock', 503);
    }
    const base = BASE_MOCK_PRICES[item.id] ?? { price: 0, mrp: 0, urlSlug: encodeURIComponent(item.canonical_name) };
    const isSpinach = item.id === 'groc-spinach';
    return {
      statusCode: 200,
      storeUrl: `https://blinkit.com/s/?q=${base.urlSlug}`,
      packLabel: isSpinach ? '250g' : item.pack_size,
      availableQty: null,
      maxOrderQty: null,
      lastSeenPrice: null,
      mrpPrice: null,
      inStock: null,
      etaLabel: cluster === 'blr-east' ? '12 mins' : '15–25 mins',
    };
  }
}
