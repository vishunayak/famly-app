import { BasePlatformAdapter, sleep } from './base';
import type { AdapterSearchOptions, ItemType, PlatformKey, PlatformProductMatch } from '../types';

export class Tata1mgAdapter extends BasePlatformAdapter {
  readonly key: PlatformKey = 'tata1mg';
  readonly supportedTypes: ItemType[] = ['medicine'];

  buildFallbackSearchUrl(query: string): string {
    return `https://www.1mg.com/search/all?name=${encodeURIComponent(query)}`;
  }

  protected async fetchMock(query: string, pincode: string, options: AdapterSearchOptions): Promise<PlatformProductMatch[]> {
    await sleep(45);
    const item = options.canonicalItem;
    if (!item || item.type !== 'medicine') return [];
    const ref = item.storeRefs.tata1mg;
    if (!ref) return [];

    return [
      {
        platform: this.key,
        title: `${item.canonicalName} (${item.packSize})`,
        packSize: item.packSize,
        priceInr: ref.priceInr,
        mrpInr: ref.mrpInr,
        inStock: true,
        eta: pincode.startsWith('560') ? 'Same day (6-9 PM)' : 'Tomorrow',
        url: ref.url,
        saltComposition: item.saltComposition,
        confidence: 0.96,
      },
    ];
  }

  protected async fetchLive(_query: string, _pincode: string, _options: AdapterSearchOptions): Promise<PlatformProductMatch[]> {
    throw new Error('Live partner fetcher not configured for tata1mg; use ADAPTER_MODE=mock or deep-link fallback.');
  }
}
