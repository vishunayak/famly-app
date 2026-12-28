import { Tata1mgSyncAdapter } from './tata1mg';
import { AmazonPharmacySyncAdapter } from './amazonPharmacy';
import { AmazonNowSyncAdapter } from './amazonNow';
import { FlipkartSyncAdapter } from './flipkart';
import { BlinkitSyncAdapter } from './blinkit';
import { ZeptoSyncAdapter } from './zepto';
import { FirstClubSyncAdapter } from './firstclub';
import type { SyncAdapter } from './base';
import type { ItemCategory } from '../../../shared/src';

export const SYNC_ADAPTERS: SyncAdapter[] = [
  new Tata1mgSyncAdapter(),
  new AmazonPharmacySyncAdapter(),
  new AmazonNowSyncAdapter(),
  new FlipkartSyncAdapter(),
  new BlinkitSyncAdapter(),
  new FirstClubSyncAdapter(),
  new ZeptoSyncAdapter(),
];

export function getSyncAdaptersByCategory(category?: ItemCategory): SyncAdapter[] {
  if (!category) return SYNC_ADAPTERS;
  return SYNC_ADAPTERS.filter((a) => a.supportedCategory === category);
}
