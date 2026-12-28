import { BasePlatformAdapter, sleep } from './base';
import type { AdapterSearchOptions, ItemType, PlatformKey, PlatformProductMatch } from '../types';

export class FirstClubAdapter extends BasePlatformAdapter {
  readonly key: PlatformKey = 'firstclub';
  readonly supportedTypes: ItemType[] = ['grocery'];

  buildFallbackSearchUrl(query: string): string {
    return `https://www.firstclub.co.in/search?q=${encodeURIComponent(query)}`;
  }

  protected async fetchMock(_query: string, pincode: string, options: AdapterSearchOptions): Promise<PlatformProductMatch[]> {
    await sleep(30);
    const item = options.canonicalItem;
    if (!item || item.type !== 'grocery') return [];
    const ref = item.storeRefs.firstclub;
    if (!ref) return [];

    return [
      {
        platform: this.key,
        title: item.canonicalName,
        packSize: item.unit,
        priceInr: ref.priceInr,
        mrpInr: ref.mrpInr,
        inStock: true,
        eta: pincode.startsWith('560') ? '2 hrs (curated slot)' : 'Same day',
        url: ref.url,
        dietaryTags: item.dietaryTags,
        confidence: 0.95,
      },
    ];
  }

  protected async fetchLive(_query: string, _pincode: string, _options: AdapterSearchOptions): Promise<PlatformProductMatch[]> {
    throw new Error('Live partner fetcher not configured for firstclub; use ADAPTER_MODE=mock or deep-link fallback.');
  }
}
