import express, { Express, NextFunction, Request, Response } from 'express';
import cors from 'cors';

export interface ServiceConfig {
  serviceName: string;
  port: number;
  projectId: string;
}

export interface AuthedRequest extends Request {
  householdId?: string;
  userId?: string;
  coordinatorId?: string;
  coordinatorName?: string;
  requestId?: string;
}

export function logInfo(service: string, message: string, meta: Record<string, unknown> = {}) {
  console.log(JSON.stringify({ severity: 'INFO', service, message, ...meta, time: new Date().toISOString() }));
}

export function logError(service: string, message: string, error?: unknown) {
  console.error(
    JSON.stringify({
      severity: 'ERROR',
      service,
      message,
      error: error instanceof Error ? error.message : String(error ?? ''),
      time: new Date().toISOString(),
    })
  );
}

export function createServiceApp(config: ServiceConfig): Express {
  const app = express();
  app.disable('x-powered-by');

  const allowedOrigins = (process.env.CORS_ALLOWED_ORIGINS || 'http://localhost:8081,http://localhost:19006,http://localhost:8080')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
          return cb(null, true);
        }
        return cb(null, false);
      },
      allowedHeaders: [
        'Content-Type',
        'Authorization',
        'Idempotency-Key',
        'X-Idempotency-Key',
        'X-Household-Id',
        'X-Coordinator-Id',
        'X-Coordinator-Name',
        'X-Request-Id',
        'X-Correlation-Id',
      ],
      exposedHeaders: ['Idempotency-Key', 'Idempotency-Replayed', 'X-Request-Id', 'Retry-After'],
    })
  );

  // Request correlation ID + security headers
  app.use((req: AuthedRequest, res: Response, next: NextFunction) => {
    const incomingId = req.header('x-request-id') || req.header('x-correlation-id');
    const requestId =
      typeof incomingId === 'string' && incomingId.trim()
        ? incomingId.trim().slice(0, 64)
        : generateId('req');
    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  // Lightweight per-IP rate limiter to protect APIs & AI endpoints
  const maxPerMin = Number(process.env.RATE_LIMIT_MAX_PER_MIN || 120);
  const buckets = new Map<string, { count: number; resetAt: number }>();
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.path === '/health') return next();
    const key = req.ip || 'unknown';
    const now = Date.now();
    const entry = buckets.get(key);
    if (!entry || now > entry.resetAt) {
      buckets.set(key, { count: 1, resetAt: now + 60_000 });
      return next();
    }
    if (entry.count >= maxPerMin) {
      res.status(429).json({ ok: false, service: config.serviceName, error: 'Too many requests' });
      return;
    }
    entry.count += 1;
    next();
  });

  app.use(express.json({ limit: '1mb' }));

  app.get('/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      service: config.serviceName,
      project: config.projectId,
      region: process.env.GCP_REGION || 'asia-south1',
      mode: process.env.DATA_MODE || 'memory',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/', (_req: Request, res: Response) => {
    res.json({
      service: config.serviceName,
      status: 'running',
      health: '/health',
    });
  });

  return app;
}

/**
 * Auth middleware designed for GCP Identity Platform / Firebase Auth.
 * In local dev (`AUTH_MODE=dev`, default), reads `x-household-id` header
 * (falling back to `demo-household`).
 */
export function requireHouseholdAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authMode = process.env.AUTH_MODE || 'dev';

  if (authMode === 'dev') {
    const headerHousehold = req.header('x-household-id') || req.query.householdId;
    req.householdId = typeof headerHousehold === 'string' && headerHousehold.trim()
      ? headerHousehold.trim()
      : 'demo-household';
    req.userId = req.householdId;
    const coordId = req.header('x-coordinator-id');
    const coordName = req.header('x-coordinator-name');
    if (typeof coordId === 'string' && coordId.trim()) req.coordinatorId = coordId.trim();
    if (typeof coordName === 'string' && coordName.trim()) req.coordinatorName = coordName.trim();
    return next();
  }

  const authHeader = req.header('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ ok: false, error: 'Missing Bearer token' });
    return;
  }

  // In production Cloud Run, verify Firebase ID token using firebase-admin
  // or Google OAuth token verification before accepting the request.
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ ok: false, error: 'Empty Bearer token' });
    return;
  }

  req.householdId = req.header('x-household-id') || 'verified-household';
  req.userId = req.householdId;
  const coordId = req.header('x-coordinator-id');
  const coordName = req.header('x-coordinator-name');
  if (typeof coordId === 'string' && coordId.trim()) req.coordinatorId = coordId.trim();
  if (typeof coordName === 'string' && coordName.trim()) req.coordinatorName = coordName.trim();
  next();
}

export function okResponse<T>(res: Response, service: string, data: T, status = 200) {
  res.status(status).json({
    ok: true,
    service,
    data,
    timestamp: new Date().toISOString(),
  });
}

export function errorHandler(service: string) {
  return (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    logError(service, 'Unhandled error', err);
    res.status(500).json({
      ok: false,
      service,
      error: err instanceof Error ? err.message : 'Internal server error',
      timestamp: new Date().toISOString(),
    });
  };
}

export function startService(app: Express, config: ServiceConfig) {
  app.use(errorHandler(config.serviceName));
  app.listen(config.port, () => {
    logInfo(config.serviceName, `listening on :${config.port}`, {
      projectId: config.projectId,
      mode: process.env.DATA_MODE || 'memory',
    });
  });
}

export function generateId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Switchable seed data flag (defaults to ON for local/dev experience).
 * Set ENABLE_SEED_DATA=false to start with completely empty collections.
 */
export function isSeedDataEnabled(): boolean {
  const val = process.env.ENABLE_SEED_DATA;
  if (val === undefined || val === '') return true;
  return val.toLowerCase() !== 'false' && val !== '0';
}

export * from './ports';
export * from './memoryDb';
export * from './firestoreDb';
export * from './auditLog';
export * from './idempotency';
export * from './queueBrokers';
export * from './asyncQueue';
