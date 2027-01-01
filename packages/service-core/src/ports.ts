/**
 * Cloud-agnostic Port interfaces (Hexagonal / Ports & Adapters).
 * Business logic in every microservice should depend ONLY on these interfaces,
 * never directly on GCP, AWS, Azure, or vendor-specific SDKs.
 */

export interface DatabasePort<T extends { id: string }> {
  getById(collection: string, id: string): Promise<T | null>;
  list(collection: string, filter?: Record<string, unknown>): Promise<T[]>;
  put(collection: string, item: T): Promise<T>;
  delete(collection: string, id: string): Promise<boolean>;
}

export interface ObjectStoragePort {
  createSignedUploadUrl(path: string, contentType: string, ttlSeconds: number): Promise<{
    url: string;
    expiresAt: string;
    storagePath: string;
  }>;
  createSignedDownloadUrl(path: string, ttlSeconds: number): Promise<{
    url: string;
    expiresAt: string;
  }>;
}

export interface EventBusPort {
  publish(topic: string, payload: Record<string, unknown>): Promise<{ messageId: string }>;
}

export interface SecretStorePort {
  getSecret(name: string): Promise<string | undefined>;
}

export interface AiProviderPort {
  generateJson<T>(prompt: string, context?: Record<string, unknown>): Promise<T>;
}

export interface AuthPrincipal {
  userId: string;
  householdId: string;
  provider: string;
}

export interface AuthPort {
  verifyToken(authorizationHeader: string | undefined): Promise<AuthPrincipal>;
}

export interface RuntimeProviders {
  dbProvider: 'memory' | 'firestore' | 'postgres';
  storageProvider: 'local' | 'gcs' | 's3';
  eventBusProvider: 'memory' | 'pubsub' | 'redis';
  queueProvider: 'database' | 'memory' | 'gcp_pubsub' | 'aws_sqs';
  authProvider: 'dev' | 'firebase' | 'oidc';
  aiProvider: 'heuristic' | 'gemini' | 'openai' | 'ollama';
}

export function getRuntimeProviders(): RuntimeProviders {
  const dbProvider = (process.env.DB_PROVIDER as RuntimeProviders['dbProvider']) || 'memory';
  const rawQueue = (process.env.QUEUE_PROVIDER || '').trim().toLowerCase();
  const queueProvider: RuntimeProviders['queueProvider'] =
    rawQueue === 'gcp_pubsub' || rawQueue === 'pubsub' || rawQueue === 'gcp'
      ? 'gcp_pubsub'
      : rawQueue === 'aws_sqs' || rawQueue === 'sqs' || rawQueue === 'aws'
      ? 'aws_sqs'
      : rawQueue === 'memory'
      ? 'memory'
      : rawQueue === 'database' || rawQueue === 'firestore'
      ? 'database'
      : dbProvider === 'firestore'
      ? 'database'
      : 'memory';
  return {
    dbProvider,
    storageProvider: (process.env.STORAGE_PROVIDER as RuntimeProviders['storageProvider']) || 'local',
    eventBusProvider: (process.env.EVENT_BUS_PROVIDER as RuntimeProviders['eventBusProvider']) || 'memory',
    queueProvider,
    authProvider: (process.env.AUTH_PROVIDER as RuntimeProviders['authProvider']) || 'dev',
    aiProvider: (process.env.AI_PROVIDER as RuntimeProviders['aiProvider']) || 'heuristic',
  };
}
