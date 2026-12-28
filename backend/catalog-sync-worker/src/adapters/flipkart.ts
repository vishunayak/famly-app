import {
  AdapterHttpError,
  isSimulatedFailure,
  type SyncAdapter,
  type SyncFetchResult,
} from './base';
import type { AdapterMode, CatalogItemRecord, PincodeCluster } from '../../../shared/src';

export class FlipkartSyncAdapter implements SyncAdapter {
  readonly platform = 'flipkart' as const;
  readonly supportedCategory = 'grocery' as const;

  async fetchOffer(
    item: CatalogItemRecord,
    _pincode: string,
    cluster: PincodeCluster,
    mode: AdapterMode
  ): Promise<SyncFetchResult> {
    if (isSimulatedFailure(this.platform)) {
      throw new AdapterHttpError('Simulated 429 rate-limit from flipkart', 429);
    }
    if (mode === 'live') {
      throw new AdapterHttpError(
        'Live item-level scraper not enabled for flipkart; WebView verification updates live prices.',
        503
      );
    }
    const isSpinach = item.id === 'groc-spinach';
    return {
      statusCode: 200,
      storeUrl: `https://www.flipkart.com/search?q=${encodeURIComponent(item.canonical_name)}`,
      packLabel: isSpinach ? '500g' : item.pack_size,
      availableQty: null,
      maxOrderQty: null,
      lastSeenPrice: null,
      mrpPrice: null,
      inStock: null,
      etaLabel: cluster === 'blr-east' ? '15–20 mins' : '1–2 days',
    };
  }
}
