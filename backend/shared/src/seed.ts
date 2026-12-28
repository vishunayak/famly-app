import { getEmulatorFirestore } from './firebase';
import { FirestoreCatalogRepository } from './firestoreRepository';
import {
  ALL_PLATFORMS,
  buildInitialServiceabilityRecords,
  PLATFORMS_BY_CATEGORY,
} from './constants';
import { buildValidationCatalogItems } from './validationCatalog';
import type { ItemCategory } from './types';

export async function seedValidationCatalog(): Promise<{
  itemsSeeded: number;
  adaptersInitialized: number;
  serviceabilityInitialized: number;
}> {
  const db = getEmulatorFirestore();
  const repo = new FirestoreCatalogRepository(db);
  const now = new Date().toISOString();
  const items = buildValidationCatalogItems(now);

  for (const item of items) {
    await repo.upsertCatalogItem(item);
  }

  // Initialize adapter_health docs for all 6 independent adapters
  let adaptersInitialized = 0;
  for (const platform of ALL_PLATFORMS) {
    const existing = await repo.getAdapterHealth(platform);
    if (!existing) {
      const categories: ItemCategory[] = [];
      if (PLATFORMS_BY_CATEGORY.medicine.includes(platform)) categories.push('medicine');
      if (PLATFORMS_BY_CATEGORY.grocery.includes(platform)) categories.push('grocery');
      await repo.saveAdapterHealth({
        platform,
        supported_categories: categories,
        state: 'closed',
        consecutive_failures: 0,
        last_status_code: null,
        last_error: null,
        degraded_until: null,
        last_success_at: null,
        last_synced_by_cluster: {},
        updated_at: now,
      });
      adaptersInitialized += 1;
    }
  }

  // Initialize platform_serviceability ONLY when absent (never clobbers WebView-verified rows)
  let serviceabilityInitialized = 0;
  for (const rec of buildInitialServiceabilityRecords(now)) {
    const existing = await repo.getServiceability(rec.platform, rec.pincode_cluster);
    if (!existing) {
      await repo.saveServiceability(rec);
      serviceabilityInitialized += 1;
    }
  }

  // Initialize first-class `pincodes` registry (zero fake verified platforms)
  const initialPins = [
    { pincode: '560066', pincode_cluster: 'blr-east', area_label: 'Whitefield / BLR East' },
    { pincode: '576107', pincode_cluster: 'udupi-cluster', area_label: 'Udupi' },
  ];
  for (const p of initialPins) {
    const existingPin = await repo.getPincode(p.pincode);
    if (!existingPin) {
      await repo.upsertPincode({
        ...p,
        verified_platforms: [],
        last_active_at: now,
        last_verified_at: null,
      });
    }
  }

  return { itemsSeeded: items.length, adaptersInitialized, serviceabilityInitialized };
}

if (require.main === module) {
  seedValidationCatalog()
    .then((res) => {
      console.log(
        JSON.stringify({
          event: 'seed_complete',
          emulatorHost: process.env.FIRESTORE_EMULATOR_HOST,
          projectId: process.env.FIREBASE_PROJECT_ID || process.env.GCP_PROJECT_ID || 'catalog-local-dev',
          ...res,
        })
      );
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
