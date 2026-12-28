import { Tata1mgAdapter } from './tata1mg';
import { AmazonPharmacyAdapter } from './amazonPharmacy';
import { BlinkitAdapter } from './blinkit';
import { ZeptoAdapter } from './zepto';
import { FirstClubAdapter } from './firstclub';
import type { ItemType, PlatformAdapter } from '../types';

/**
 * Registry of all 5 completely isolated platform adapters.
 * Each adapter owns its own timeout, circuit breaker, fallback URL, and fetcher.
 */
export const PLATFORM_ADAPTERS: PlatformAdapter[] = [
  new Tata1mgAdapter(),
  new AmazonPharmacyAdapter(),
  new BlinkitAdapter(),
  new ZeptoAdapter(),
  new FirstClubAdapter(),
];

export function getAdaptersForType(type: ItemType): PlatformAdapter[] {
  return PLATFORM_ADAPTERS.filter((adapter) => adapter.supportedTypes.includes(type));
}
