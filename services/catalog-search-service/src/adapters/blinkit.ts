import { BasePlatformAdapter, sleep } from './base';
import type { AdapterSearchOptions, ItemType, PlatformKey, PlatformProductMatch } from '../types';

export class BlinkitAdapter extends BasePlatformAdapter {
  readonly key: PlatformKey = 'blinkit';
  readonly supportedTypes: ItemType[] = ['grocery'];

  buildFallbackSearchUrl(query: string): string {
    return `https://blinkit.com/s/?q=${encodeURIComponent(query)}`;
  }

  protected async fetchMock(_query: string, pincode: string, options: AdapterSearchOptions): Promise<PlatformProductMatch[]> {
    await sleep(35);
    const item = options.canonicalItem;
    if (!item || item.type !== 'grocery') return [];
    const ref = item.storeRefs.blinkit;
    if (!ref) return [];

    return [
      {
        platform: this.key,
        title: item.canonicalName,
        packSize: item.unit,
        priceInr: ref.priceInr,
        mrpInr: ref.mrpInr,
        inStock: true,
        eta: pincode.startsWith('560') ? '12 mins' : '15-20 mins',
        url: ref.url,
        dietaryTags: item.dietaryTags,
        confidence: 0.94,
      },
    ];
  }

  protected async fetchLive(_query: string, _pincode: string, _options: AdapterSearchOptions): Promise<PlatformProductMatch[]> {
    throw new Error('Live partner fetcher not configured for blinkit; use ADAPTER_MODE=mock or deep-link fallback.');
  }
}
