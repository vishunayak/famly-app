import { BasePlatformAdapter, sleep } from './base';
import type { AdapterSearchOptions, ItemType, PlatformKey, PlatformProductMatch } from '../types';

export class AmazonPharmacyAdapter extends BasePlatformAdapter {
  readonly key: PlatformKey = 'amazon_pharmacy';
  readonly supportedTypes: ItemType[] = ['medicine'];

  buildFallbackSearchUrl(query: string): string {
    return `https://www.amazon.in/s?k=${encodeURIComponent(query)}&i=hpc`;
  }

  protected async fetchMock(query: string, pincode: string, options: AdapterSearchOptions): Promise<PlatformProductMatch[]> {
    await sleep(60);
    const item = options.canonicalItem;
    if (!item || item.type !== 'medicine') return [];
    const ref = item.storeRefs.amazon_pharmacy;
    if (!ref) return [];

    return [
      {
        platform: this.key,
        title: `${item.canonicalName} (${item.packSize})`,
        packSize: item.packSize,
        priceInr: ref.priceInr,
        mrpInr: ref.mrpInr,
        inStock: true,
        eta: pincode.startsWith('560') ? 'Tomorrow by 11 AM' : '1-2 days',
        url: ref.url,
        saltComposition: item.saltComposition,
        confidence: 0.95,
      },
    ];
  }

  protected async fetchLive(_query: string, _pincode: string, _options: AdapterSearchOptions): Promise<PlatformProductMatch[]> {
    throw new Error('Live partner fetcher not configured for amazon_pharmacy; use ADAPTER_MODE=mock or deep-link fallback.');
  }
}
