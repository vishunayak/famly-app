import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { createDatabaseAdapter } from './firestoreDb';
import type { DatabasePort } from './ports';
import type { AuthedRequest } from './index';

export type IdempotencyStatus = 'in_progress' | 'completed';

export interface IdempotencyRecord {
  id: string;
  key: string;
  service: string;
  householdId: string;
  method: string;
  path: string;
  requestHash: string;
  status: IdempotencyStatus;
  statusCode?: number;
  responseBody?: unknown;
  createdAt: string;
  updatedAt: string;
  lockedUntil: string;
  expiresAt: string;
}

export interface IdempotencyMiddlewareOptions {
  serviceName: string;
  ttlMs?: number;
  lockTimeoutMs?: number;
  required?: boolean;
  collection?: string;
  db?: DatabasePort<IdempotencyRecord>;
}

const DEFAULT_COLLECTION = 'idempotency_keys';
const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const DEFAULT_LOCK_TIMEOUT_MS = 30 * 1000; // 30 seconds

/**
 * Deterministic canonical JSON stringification so key ordering differences
 * never produce false-positive payload mismatch errors.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => canonicalJson(v)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys
    .filter((k) => obj[k] !== undefined)
    .map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`)
    .join(',')}}`;
}

export function computeRequestHash(
  method: string,
  path: string,
  householdId: string,
  body: unknown
): string {
  return crypto
    .createHash('sha256')
    .update(`${method.toUpperCase()}|${path}|${householdId}|${canonicalJson(body ?? {})}`)
    .digest('hex');
}

export function buildIdempotencyDocId(
  serviceName: string,
  householdId: string,
  rawKey: string
): string {
  const digest = crypto
    .createHash('sha256')
    .update(`${serviceName}::${householdId}::${rawKey.trim()}`)
    .digest('hex')
    .slice(0, 32);
  return `idem_${digest}`;
}

export function extractIdempotencyKey(req: Request): string | null {
  const header = req.header('idempotency-key') || req.header('x-idempotency-key');
  if (!header || typeof header !== 'string') return null;
  const trimmed = header.trim();
  return trimmed.length > 0 ? trimmed.slice(0, 128) : null;
}

/**
 * Express middleware providing Stripe-grade Idempotency-Key semantics:
 * - Same key + same payload after completion -> replays exact cached status & JSON with `Idempotency-Replayed: true`.
 * - Same key + different payload -> 422 Unprocessable Entity (prevents accidental key reuse bugs).
 * - Same key while first request is still in-flight -> 409 Conflict (`Retry-After: 1`).
 * - First request fails with 5xx -> lock is released so client retries safely with the same key.
 * - No key provided -> passes through cleanly unless `required: true`.
 */
export function idempotencyMiddleware(options: IdempotencyMiddlewareOptions) {
  const {
    serviceName,
    ttlMs = DEFAULT_TTL_MS,
    lockTimeoutMs = DEFAULT_LOCK_TIMEOUT_MS,
    required = false,
    collection = DEFAULT_COLLECTION,
  } = options;
  const db = options.db ?? createDatabaseAdapter<IdempotencyRecord>();

  return async (req: AuthedRequest, res: Response, next: NextFunction) => {
    // Only protect mutating methods
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase())) {
      return next();
    }

    const rawKey = extractIdempotencyKey(req);
    if (!rawKey) {
      if (required) {
        res.status(400).json({
          ok: false,
          service: serviceName,
          code: 'IDEMPOTENCY_KEY_REQUIRED',
          error: 'Idempotency-Key header is required for this operation.',
        });
        return;
      }
      return next();
    }

    const householdId = req.householdId || req.header('x-household-id') || 'global';
    const docId = buildIdempotencyDocId(serviceName, householdId, rawKey);
    const routePath = req.baseUrl ? `${req.baseUrl}${req.path}` : req.path;
    const requestHash = computeRequestHash(req.method, routePath, householdId, req.body);
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    try {
      const existing = await db.getById(collection, docId);

      if (existing) {
        const isExpired = Date.parse(existing.expiresAt) <= nowMs;
        if (!isExpired) {
          if (existing.requestHash !== requestHash) {
            res.status(422).json({
              ok: false,
              service: serviceName,
              code: 'IDEMPOTENCY_PAYLOAD_MISMATCH',
              error: 'Idempotency-Key was already used with a different request payload.',
            });
            return;
          }

          if (existing.status === 'completed') {
            res.setHeader('Idempotency-Key', rawKey);
            res.setHeader('Idempotency-Replayed', 'true');
            res.status(existing.statusCode ?? 200).json(existing.responseBody);
            return;
          }

          if (existing.status === 'in_progress' && Date.parse(existing.lockedUntil) > nowMs) {
            res.setHeader('Retry-After', '1');
            res.status(409).json({
              ok: false,
              service: serviceName,
              code: 'IDEMPOTENCY_IN_PROGRESS',
              error: 'A request with this Idempotency-Key is currently in progress. Retry shortly.',
            });
            return;
          }
        }
      }

      const lockRecord: IdempotencyRecord = {
        id: docId,
        key: rawKey,
        service: serviceName,
        householdId,
        method: req.method.toUpperCase(),
        path: routePath,
        requestHash,
        status: 'in_progress',
        createdAt: nowIso,
        updatedAt: nowIso,
        lockedUntil: new Date(nowMs + lockTimeoutMs).toISOString(),
        expiresAt: new Date(nowMs + ttlMs).toISOString(),
      };
      await db.put(collection, lockRecord);

      let finalized = false;
      const persistResult = (statusCode: number, body: unknown) => {
        if (finalized) return;
        finalized = true;
        if (statusCode >= 500) {
          // Release lock on transient server failures so client can retry safely with the same key
          void db.delete(collection, docId).catch(() => undefined);
          return;
        }
        const completed: IdempotencyRecord = {
          ...lockRecord,
          status: 'completed',
          statusCode,
          responseBody: body,
          updatedAt: new Date().toISOString(),
        };
        void db.put(collection, completed).catch(() => undefined);
      };

      const origJson = res.json.bind(res);
      res.json = ((body: unknown) => {
        res.setHeader('Idempotency-Key', rawKey);
        res.setHeader('Idempotency-Replayed', 'false');
        persistResult(res.statusCode || 200, body);
        return origJson(body);
      }) as Response['json'];

      res.on('close', () => {
        if (!finalized && !res.writableEnded) {
          finalized = true;
          void db.delete(collection, docId).catch(() => undefined);
        }
      });

      next();
    } catch {
      // Fail-open if idempotency store has an unexpected blip rather than hard-breaking traffic
      next();
    }
  };
}

/**
 * Programmatic idempotency guard for background queue workers so at-least-once
 * queue delivery executes business side-effects effectively once.
 */
export async function runIdempotent<T>(params: {
  scopeKey: string;
  serviceName: string;
  householdId?: string;
  ttlMs?: number;
  db?: DatabasePort<IdempotencyRecord>;
  collection?: string;
  fn: () => Promise<T>;
}): Promise<{ result: T; replayed: boolean }> {
  const db = params.db ?? createDatabaseAdapter<IdempotencyRecord>();
  const collection = params.collection ?? DEFAULT_COLLECTION;
  const householdId = params.householdId ?? 'global';
  const docId = buildIdempotencyDocId(params.serviceName, householdId, params.scopeKey);
  const nowMs = Date.now();

  const existing = await db.getById(collection, docId);
  if (
    existing &&
    existing.status === 'completed' &&
    Date.parse(existing.expiresAt) > nowMs
  ) {
    return { result: existing.responseBody as T, replayed: true };
  }

  const nowIso = new Date(nowMs).toISOString();
  const lock: IdempotencyRecord = {
    id: docId,
    key: params.scopeKey,
    service: params.serviceName,
    householdId,
    method: 'WORKER',
    path: params.scopeKey,
    requestHash: params.scopeKey,
    status: 'in_progress',
    createdAt: nowIso,
    updatedAt: nowIso,
    lockedUntil: new Date(nowMs + DEFAULT_LOCK_TIMEOUT_MS).toISOString(),
    expiresAt: new Date(nowMs + (params.ttlMs ?? DEFAULT_TTL_MS)).toISOString(),
  };
  await db.put(collection, lock);

  try {
    const result = await params.fn();
    await db.put(collection, {
      ...lock,
      status: 'completed',
      statusCode: 200,
      responseBody: result,
      updatedAt: new Date().toISOString(),
    });
    return { result, replayed: false };
  } catch (err) {
    await db.delete(collection, docId).catch(() => undefined);
    throw err;
  }
}
