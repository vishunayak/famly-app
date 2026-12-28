import {
  AdapterHttpError,
  isSimulatedFailure,
  type SyncAdapter,
  type SyncFetchResult,
} from './base';
import type { AdapterMode, CatalogItemRecord, PincodeCluster } from '../../../shared/src';

export class AmazonNowSyncAdapter implements SyncAdapter {
  readonly platform = 'amazon_now' as const;
  readonly supportedCategory = 'grocery' as const;

  async fetchOffer(
    item: CatalogItemRecord,
    _pincode: string,
    cluster: PincodeCluster,
    mode: AdapterMode
  ): Promise<SyncFetchResult> {
    if (isSimulatedFailure(this.platform)) {
      throw new AdapterHttpError('Simulated 429 rate-limit from amazon_now', 429);
    }
    if (mode === 'live') {
      throw new AdapterHttpError(
        'Live item-level scraper not enabled for amazon_now; storefront probe is HTTP 200 and WebView verification updates live prices.',
        503
      );
    }
    const isSpinach = item.id === 'groc-spinach';
    return {
      statusCode: 200,
      storeUrl: 'https://www.amazon.in/alm/storefront?almBrandId=ctnow',
      packLabel: isSpinach ? '500g' : item.pack_size,
      availableQty: null,
      maxOrderQty: null,
      lastSeenPrice: null,
      mrpPrice: null,
      inStock: null,
      etaLabel: '15–30 mins',
    };
  }
}
