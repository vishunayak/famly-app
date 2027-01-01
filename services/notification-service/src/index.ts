import { Response } from 'express';
import {
  AuthedRequest,
  createAsyncQueue,
  createDatabaseAdapter,
  createServiceApp,
  generateId,
  idempotencyMiddleware,
  logInfo,
  mountQueueAdminRoutes,
  NonRetryableJobError,
  okResponse,
  QUEUE_TOPICS,
  requireHouseholdAuth,
  runIdempotent,
  startService,
} from '@app/service-core';
import { getBrandConfig } from '@app/shared';

const brand = getBrandConfig();
const SERVICE_NAME = `${brand.servicePrefix}-notification-service`;
const PORT = Number(process.env.PORT || 8088);
const PROJECT_ID = process.env.GCP_PROJECT_ID || `${brand.appSlug}-app-2026`;

export type NotificationType =
  | 'whatsapp.voice_received'
  | 'whatsapp.text_received'
  | 'refill.due_soon'
  | 'refill.overdue'
  | 'cart.ready';

export interface NotificationItem {
  id: string;
  householdId: string;
  type: NotificationType;
  priority: 'high' | 'normal';
  title: string;
  body: string;
  targetTab: 'CartTab' | 'HealthTab' | 'HomeTab';
  read: boolean;
  createdAt: string;
}

const db = createDatabaseAdapter<NotificationItem>();
const collectionPath = (householdId: string) => `households/${householdId}/notifications`;

const app = createServiceApp({ serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });
const idem = idempotencyMiddleware({ serviceName: SERVICE_NAME });

interface NotificationJobPayload {
  householdId: string;
  type: NotificationType;
  priority: 'high' | 'normal';
  title: string;
  body: string;
  targetTab: 'CartTab' | 'HealthTab' | 'HomeTab';
}

const notifQueue = createAsyncQueue({
  serviceName: SERVICE_NAME,
  jobsCollection: 'notification_queue_jobs',
  dlqCollection: 'notification_queue_dlq',
  maxConcurrency: 5,
  defaultMaxAttempts: 5,
  defaultBackoffBaseMs: 400,
});

notifQueue.registerHandler<NotificationJobPayload, NotificationItem>(
  QUEUE_TOPICS.NOTIFICATION_DISPATCH,
  async (job) => {
    const p = job.payload;
    if (!p || !p.householdId || !p.title) {
      throw new NonRetryableJobError('Notification job missing householdId or title');
    }
    const { result } = await runIdempotent({
      scopeKey: `notif_${job.idempotencyKey || job.id}`,
      serviceName: SERVICE_NAME,
      householdId: p.householdId,
      fn: async () => {
        const item: NotificationItem = {
          id: generateId('notif'),
          householdId: p.householdId,
          type: p.type,
          priority: p.priority,
          title: p.title,
          body: p.body,
          targetTab: p.targetTab,
          read: false,
          createdAt: new Date().toISOString(),
        };
        await db.put(collectionPath(p.householdId), item);
        logInfo(SERVICE_NAME, 'coordinator_notification_dispatched', {
          householdId: p.householdId,
          type: item.type,
          priority: item.priority,
        });
        return item;
      },
    });
    return result;
  }
);
notifQueue.startWorker();

mountQueueAdminRoutes(app, '/v1/notifications/queue', notifQueue, SERVICE_NAME);

app.get('/v1/notifications', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const items = (await db.list(collectionPath(householdId))).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const unreadCount = items.filter((n) => !n.read).length;
  okResponse(res, SERVICE_NAME, { householdId, unreadCount, notifications: items });
});

app.post('/v1/notifications', requireHouseholdAuth, idem, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const type = (req.body?.type || 'whatsapp.text_received') as NotificationType;
  const payload: NotificationJobPayload = {
    householdId,
    type,
    priority: req.body?.priority === 'high' || type.startsWith('refill.') ? 'high' : 'normal',
    title: String(req.body?.title || 'Family update'),
    body: String(req.body?.body || ''),
    targetTab: req.body?.targetTab || (type.startsWith('refill.') ? 'HealthTab' : 'CartTab'),
  };

  if (String(req.query.async || '').toLowerCase() === 'true') {
    const reqIdemKey = req.header('idempotency-key') || req.header('x-idempotency-key') || undefined;
    const enq = await notifQueue.enqueue(QUEUE_TOPICS.NOTIFICATION_DISPATCH, payload, {
      householdId,
      idempotencyKey: reqIdemKey,
      priority: payload.priority,
      maxAttempts: 5,
    });
    okResponse(res, SERVICE_NAME, { jobId: enq.jobId, status: enq.status, deduplicated: enq.deduplicated }, 202);
    return;
  }

  const item: NotificationItem = {
    id: generateId('notif'),
    ...payload,
    read: false,
    createdAt: new Date().toISOString(),
  };

  await db.put(collectionPath(householdId), item);
  logInfo(SERVICE_NAME, 'coordinator_notification_created', { householdId, type: item.type, priority: item.priority });
  okResponse(res, SERVICE_NAME, item, 201);
});

app.post('/v1/notifications/enqueue', requireHouseholdAuth, idem, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const type = (req.body?.type || 'whatsapp.text_received') as NotificationType;
  const payload: NotificationJobPayload = {
    householdId,
    type,
    priority: req.body?.priority === 'high' || type.startsWith('refill.') ? 'high' : 'normal',
    title: String(req.body?.title || 'Family update'),
    body: String(req.body?.body || ''),
    targetTab: req.body?.targetTab || (type.startsWith('refill.') ? 'HealthTab' : 'CartTab'),
  };
  const reqIdemKey = req.header('idempotency-key') || req.header('x-idempotency-key') || undefined;
  const enq = await notifQueue.enqueue(QUEUE_TOPICS.NOTIFICATION_DISPATCH, payload, {
    householdId,
    idempotencyKey: reqIdemKey,
    priority: payload.priority,
    maxAttempts: 5,
  });
  okResponse(
    res,
    SERVICE_NAME,
    {
      jobId: enq.jobId,
      status: enq.status,
      deduplicated: enq.deduplicated,
      statusUrl: `/v1/notifications/queue/jobs/${enq.jobId}`,
    },
    202
  );
});

app.patch('/v1/notifications/:id/read', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const col = collectionPath(householdId);
  const existing = await db.getById(col, String(req.params.id));
  if (!existing) {
    res.status(404).json({ ok: false, service: SERVICE_NAME, error: 'Notification not found' });
    return;
  }
  const updated: NotificationItem = { ...existing, read: true };
  await db.put(col, updated);
  okResponse(res, SERVICE_NAME, updated);
});

app.post('/v1/notifications/read-all', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const col = collectionPath(householdId);
  const items = await db.list(col);
  for (const item of items) {
    if (!item.read) {
      await db.put(col, { ...item, read: true });
    }
  }
  okResponse(res, SERVICE_NAME, { updated: items.length });
});

app.delete('/v1/notifications/:id', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const deleted = await db.delete(collectionPath(householdId), String(req.params.id));
  if (!deleted) {
    res.status(404).json({ ok: false, service: SERVICE_NAME, error: 'Notification not found' });
    return;
  }
  okResponse(res, SERVICE_NAME, { deleted: true, id: req.params.id });
});

startService(app, { serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });
