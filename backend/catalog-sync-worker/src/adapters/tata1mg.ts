import {
  AdapterHttpError,
  isSimulatedFailure,
  type SyncAdapter,
  type SyncFetchResult,
} from './base';
import type { AdapterMode, CatalogItemRecord, PincodeCluster } from '../../../shared/src';

export class Tata1mgSyncAdapter implements SyncAdapter {
  readonly platform = 'tata1mg' as const;
  readonly supportedCategory = 'medicine' as const;

  async fetchOffer(
    item: CatalogItemRecord,
    _pincode: string,
    cluster: PincodeCluster,
    mode: AdapterMode
  ): Promise<SyncFetchResult> {
    if (isSimulatedFailure(this.platform)) {
      throw new AdapterHttpError('Simulated 429 rate-limit from tata1mg', 429);
    }
    if (mode === 'live') {
      throw new AdapterHttpError('Live public fetcher not enabled for tata1mg; use ADAPTER_MODE=mock', 503);
    }
    const storeUrl = `https://www.1mg.com/search/all?name=${encodeURIComponent(item.canonical_name)}`;
    return {
      statusCode: 200,
      storeUrl,
      packLabel: item.pack_size,
      availableQty: null,
      maxOrderQty: null,
      lastSeenPrice: null,
      mrpPrice: null,
      inStock: null,
      etaLabel: cluster === 'blr-east' ? 'Same day (6–9 PM)' : '2–3 days (courier)',
    };
  }
}
