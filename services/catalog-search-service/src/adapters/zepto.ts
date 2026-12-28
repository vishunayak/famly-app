import { BasePlatformAdapter, sleep } from './base';
import type { AdapterSearchOptions, ItemType, PlatformKey, PlatformProductMatch } from '../types';

export class ZeptoAdapter extends BasePlatformAdapter {
  readonly key: PlatformKey = 'zepto';
  readonly supportedTypes: ItemType[] = ['grocery'];

  buildFallbackSearchUrl(query: string): string {
    return `https://www.zeptonow.com/search?query=${encodeURIComponent(query)}`;
  }

  protected async fetchMock(_query: string, pincode: string, options: AdapterSearchOptions): Promise<PlatformProductMatch[]> {
    await sleep(40);
    const item = options.canonicalItem;
    if (!item || item.type !== 'grocery') return [];
    const ref = item.storeRefs.zepto;
    if (!ref) return [];

    return [
      {
        platform: this.key,
        title: item.canonicalName,
        packSize: item.unit,
        priceInr: ref.priceInr,
        mrpInr: ref.mrpInr,
        inStock: true,
        eta: pincode.startsWith('560') ? '10 mins' : '15-20 mins',
        url: ref.url,
        dietaryTags: item.dietaryTags,
        confidence: 0.93,
      },
    ];
  }

  protected async fetchLive(_query: string, _pincode: string, _options: AdapterSearchOptions): Promise<PlatformProductMatch[]> {
    throw new Error('Live partner fetcher not configured for zepto; use ADAPTER_MODE=mock or deep-link fallback.');
  }
}
