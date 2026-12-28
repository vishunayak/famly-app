import { initializeApp, getApps, App } from 'firebase-admin/app';
import { getFirestore, Firestore } from 'firebase-admin/firestore';

let cachedApp: App | null = null;
let cachedDb: Firestore | null = null;

/**
 * Initializes Firebase Admin pointing strictly at the local Firestore Emulator
 * when FIRESTORE_EMULATOR_HOST is configured (never touches production Firebase).
 */
export function getEmulatorFirestore(): Firestore {
  if (cachedDb) return cachedDb;

  const projectId =
    process.env.FIREBASE_PROJECT_ID ||
    process.env.GCP_PROJECT_ID ||
    'catalog-local-dev';

  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    // Default safely to local emulator host so local scripts never accidentally hit prod.
    process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8089';
  }

  if (getApps().length === 0) {
    cachedApp = initializeApp({ projectId });
  } else {
    cachedApp = getApps()[0];
  }

  cachedDb = getFirestore(cachedApp);
  cachedDb.settings({ ignoreUndefinedProperties: true });
  return cachedDb;
}
