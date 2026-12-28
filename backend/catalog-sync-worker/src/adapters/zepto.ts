import {
  AdapterHttpError,
  BASE_MOCK_PRICES,
  isSimulatedFailure,
  type SyncAdapter,
  type SyncFetchResult,
} from './base';
import type { AdapterMode, CatalogItemRecord, PincodeCluster } from '../../../shared/src';

export class ZeptoSyncAdapter implements SyncAdapter {
  readonly platform = 'zepto' as const;
  readonly supportedCategory = 'grocery' as const;

  async fetchOffer(
    item: CatalogItemRecord,
    _pincode: string,
    cluster: PincodeCluster,
    mode: AdapterMode
  ): Promise<SyncFetchResult> {
    if (isSimulatedFailure(this.platform)) {
      throw new AdapterHttpError('Simulated 429 rate-limit from zepto', 429);
    }
    if (mode === 'live') {
      throw new AdapterHttpError('Live public fetcher not enabled for zepto; use ADAPTER_MODE=mock', 503);
    }
    const base = BASE_MOCK_PRICES[item.id] ?? { price: 0, mrp: 0, urlSlug: encodeURIComponent(item.canonical_name) };
    return {
      statusCode: 200,
      storeUrl: `https://www.zeptonow.com/search?query=${base.urlSlug}`,
      packLabel: item.pack_size,
      availableQty: null,
      maxOrderQty: null,
      lastSeenPrice: null,
      mrpPrice: null,
      inStock: null,
      etaLabel: cluster === 'blr-east' ? '15 mins' : '30 mins',
    };
  }
}
