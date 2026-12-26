import { Response } from 'express';
import {
  AuthedRequest,
  createServiceApp,
  generateId,
  InMemoryDatabaseAdapter,
  isSeedDataEnabled,
  logInfo,
  okResponse,
  requireHouseholdAuth,
  startService,
} from '@famly/service-core';
import { getBrandConfig } from '@famly/shared';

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

const db = new InMemoryDatabaseAdapter<NotificationItem>();
const seededHouseholds = new Set<string>();

function collectionPath(householdId: string): string {
  return `households/${householdId}/notifications`;
}

async function ensureSeeded(householdId: string): Promise<void> {
  if (seededHouseholds.has(householdId)) return;
  seededHouseholds.add(householdId);
  if (!isSeedDataEnabled()) return;

  const col = collectionPath(householdId);
  const now = Date.now();
  const seeds: NotificationItem[] = [
    {
      id: 'notif_seed_refill_1',
      householdId,
      type: 'refill.due_soon',
      priority: 'high',
      title: 'Refill due in 4 days: Telma 40',
      body: "Papa's BP medicine is running low. Add to Cart before stock runs out.",
      targetTab: 'HealthTab',
      read: false,
      createdAt: new Date(now - 5 * 60_000).toISOString(),
    },
    {
      id: 'notif_seed_voice_1',
      householdId,
      type: 'whatsapp.voice_received',
      priority: 'high',
      title: 'New voice note from Papa (0:14)',
      body: '“BP wali goli, dahi, normal atta, aur fresh palak mangwa do.”',
      targetTab: 'CartTab',
      read: false,
      createdAt: new Date(now - 10 * 60_000).toISOString(),
    },
    {
      id: 'notif_seed_text_1',
      householdId,
      type: 'whatsapp.text_received',
      priority: 'normal',
      title: 'New WhatsApp text from Amma',
      body: '“Shelcal aur sugar test strips bhej dena, aur ek Ecosprin bhi.”',
      targetTab: 'CartTab',
      read: false,
      createdAt: new Date(now - 25 * 60_000).toISOString(),
    },
  ];

  for (const item of seeds) {
    await db.put(col, item);
  }
}

const app = createServiceApp({ serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });

app.get('/v1/notifications', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  await ensureSeeded(householdId);
  const items = (await db.list(collectionPath(householdId))).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
  const unreadCount = items.filter((n) => !n.read).length;
  okResponse(res, SERVICE_NAME, { householdId, unreadCount, notifications: items });
});

app.post('/v1/notifications', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  await ensureSeeded(householdId);
  const type = (req.body?.type || 'whatsapp.text_received') as NotificationType;
  const item: NotificationItem = {
    id: generateId('notif'),
    householdId,
    type,
    priority: req.body?.priority === 'high' || type.startsWith('refill.') ? 'high' : 'normal',
    title: String(req.body?.title || 'Family update'),
    body: String(req.body?.body || ''),
    targetTab: req.body?.targetTab || (type.startsWith('refill.') ? 'HealthTab' : 'CartTab'),
    read: false,
    createdAt: new Date().toISOString(),
  };

  await db.put(collectionPath(householdId), item);
  // Hook point for FCM / Expo Push / WhatsApp coordinator alert in production
  logInfo(SERVICE_NAME, 'coordinator_notification_created', {
    householdId,
    type: item.type,
    priority: item.priority,
  });
  okResponse(res, SERVICE_NAME, item, 201);
});

app.patch('/v1/notifications/:id/read', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  await ensureSeeded(householdId);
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
  await ensureSeeded(householdId);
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
  await ensureSeeded(householdId);
  const deleted = await db.delete(collectionPath(householdId), String(req.params.id));
  if (!deleted) {
    res.status(404).json({ ok: false, service: SERVICE_NAME, error: 'Notification not found' });
    return;
  }
  okResponse(res, SERVICE_NAME, { deleted: true, id: req.params.id });
});

startService(app, { serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });
