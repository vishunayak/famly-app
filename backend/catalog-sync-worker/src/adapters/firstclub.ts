import {
  AdapterHttpError,
  isSimulatedFailure,
  type SyncAdapter,
  type SyncFetchResult,
} from './base';
import type { AdapterMode, CatalogItemRecord, PincodeCluster } from '../../../shared/src';

export class FirstClubSyncAdapter implements SyncAdapter {
  readonly platform = 'firstclub' as const;
  readonly supportedCategory = 'grocery' as const;

  async fetchOffer(
    item: CatalogItemRecord,
    _pincode: string,
    cluster: PincodeCluster,
    mode: AdapterMode
  ): Promise<SyncFetchResult> {
    if (isSimulatedFailure(this.platform)) {
      throw new AdapterHttpError('Simulated 403 block from firstclub', 403);
    }
    if (mode === 'live') {
      throw new AdapterHttpError('Live public fetcher not enabled for firstclub; use ADAPTER_MODE=mock', 503);
    }
    const isSpinach = item.id === 'groc-spinach';
    return {
      statusCode: 200,
      storeUrl: 'https://www.firstclub.site/',
      packLabel: isSpinach ? '200g' : item.pack_size,
      availableQty: null,
      maxOrderQty: null,
      lastSeenPrice: null,
      mrpPrice: null,
      inStock: null,
      etaLabel: cluster === 'blr-east' ? '30 mins' : 'Check in app',
    };
  }
}
