import { Firestore } from '@google-cloud/firestore';
import type { DatabasePort } from './ports';
import { InMemoryDatabaseAdapter } from './memoryDb';

let sharedFirestore: Firestore | null = null;

function getFirestoreClient(): Firestore {
  if (!sharedFirestore) {
    sharedFirestore = new Firestore({
      projectId: process.env.GCP_PROJECT_ID || 'famly-app-2026',
    });
  }
  return sharedFirestore;
}

/**
 * Firestore implementation of DatabasePort.
 * Automatically targets the local Firestore Emulator when
 * FIRESTORE_EMULATOR_HOST is set (e.g. 127.0.0.1:8089),
 * and live GCP Firestore (asia-south1) in production.
 */
export class FirestoreDatabaseAdapter<T extends { id: string }> implements DatabasePort<T> {
  private db = getFirestoreClient();

  async getById(collection: string, id: string): Promise<T | null> {
    const snap = await this.db.collection(collection).doc(id).get();
    if (!snap.exists) return null;
    return snap.data() as T;
  }

  async list(collection: string, filter?: Record<string, unknown>): Promise<T[]> {
    let ref: FirebaseFirestore.Query = this.db.collection(collection);
    if (filter) {
      for (const [k, v] of Object.entries(filter)) {
        if (v !== undefined) {
          ref = ref.where(k, '==', v);
        }
      }
    }
    const snap = await ref.get();
    return snap.docs.map((d) => d.data() as T);
  }

  async put(collection: string, item: T): Promise<T> {
    await this.db.collection(collection).doc(item.id).set(item, { merge: true });
    return item;
  }

  async delete(collection: string, id: string): Promise<boolean> {
    const docRef = this.db.collection(collection).doc(id);
    const snap = await docRef.get();
    if (!snap.exists) return false;
    await docRef.delete();
    return true;
  }
}

/**
 * Cloud-agnostic database adapter factory.
 * Set DB_PROVIDER=firestore to use the local Firestore Emulator or live Firestore.
 */
export function createDatabaseAdapter<T extends { id: string }>(): DatabasePort<T> {
  const provider = (process.env.DB_PROVIDER || 'memory').toLowerCase();
  if (provider === 'firestore') {
    return new FirestoreDatabaseAdapter<T>();
  }
  return new InMemoryDatabaseAdapter<T>();
}
