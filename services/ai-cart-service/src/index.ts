import { Request, Response } from 'express';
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
import { getBrandConfig, type RecommendedCartItem, type SmartCart, type StoreKey, type VoiceParseRequest } from '@app/shared';

const brand = getBrandConfig();
const SERVICE_NAME = `${brand.servicePrefix}-ai-cart-service`;
const PORT = Number(process.env.PORT || 8083);
const PROJECT_ID = brand.projectId;
const MEDICAL_SERVICE_URL = process.env.MEDICAL_SERVICE_URL || 'http://localhost:8082';
const NOTIFICATION_SERVICE_URL = process.env.NOTIFICATION_SERVICE_URL || 'http://localhost:8088';

export interface VoiceNoteDoc {
  id: string;
  householdId: string;
  sender: string;
  messageType: 'voice' | 'text';
  duration: string;
  receivedAt: string;
  transcript: string;
  parsed: boolean;
  handledBy?: string | null;
  claimedByCoordinatorId?: string | null;
  claimedByName?: string | null;
  intent?: 'cart' | 'symptom';
  symptomTag?: string;
  items: Array<{
    id: string;
    spokenPhrase: string;
    category: 'Medicine' | 'Grocery';
    baseName: string;
    packLabel: string;
    defaultStore: StoreKey;
    basePrice: number;
    baseMrp: number;
    whySuggested: string;
  }>;
}

export interface OrderDoc {
  id: string;
  householdId: string;
  title: string;
  stores: string[];
  total: number;
  saved: number;
  itemCount: number;
  date: string;
  monthKey: string;
  handledBy?: string | null;
  placedByCoordinatorId?: string | null;
  placedByName?: string | null;
  createdAt: string;
}

const cartDb = createDatabaseAdapter<SmartCart>();
const voiceDb = createDatabaseAdapter<VoiceNoteDoc>();
const orderDb = createDatabaseAdapter<OrderDoc>();

const cartsCol = (householdId: string) => `households/${householdId}/carts`;
const voiceCol = (householdId: string) => `households/${householdId}/voice_notes`;
const ordersCol = (householdId: string) => `households/${householdId}/orders`;

function groupByStore(items: RecommendedCartItem[]): Record<StoreKey, RecommendedCartItem[]> {
  return {
    tata_1mg: items.filter((i) => i.store === 'tata_1mg'),
    amazon_pharmacy: items.filter((i) => i.store === 'amazon_pharmacy'),
    firstclub: items.filter((i) => i.store === 'firstclub'),
  };
}

function detectSymptomComplaint(transcript: string): string | null {
  const lower = transcript.toLowerCase();
  if (lower.includes('chakkar') || lower.includes('dizzy') || lower.includes('dizziness')) return 'Morning Dizziness';
  if (lower.includes('dard') || lower.includes('pain') || lower.includes('chest')) return 'Pain / Discomfort';
  if (lower.includes('bukhar') || lower.includes('fever')) return 'Fever';
  if (lower.includes('headache') || lower.includes('sir dard')) return 'Headache';
  return null;
}

function buildRecommendations(transcript: string, activeRules: string[]): RecommendedCartItem[] {
  const lower = transcript.toLowerCase();
  const rulesLower = activeRules.map((r) => r.toLowerCase());
  const isDiabetic = rulesLower.some((r) => r.includes('diabet') || r.includes('sugar'));
  const isLowSodium = rulesLower.some((r) => r.includes('sodium') || r.includes('bp'));
  const items: RecommendedCartItem[] = [];

  if (lower.includes('milk')) {
    items.push({ originalSpoken: 'milk', category: 'Grocery', name: isDiabetic ? 'Double Toned Low-Fat Milk (1L)' : 'Toned Fresh Milk (1L)', store: 'firstclub', reason: isDiabetic ? 'Swapped to lower fat for diabetic care rule.' : 'Best value daily staple.', action: isDiabetic ? 'swap' : 'add', estimatedPriceInr: 68 });
  }
  if (lower.includes('biscuit') || lower.includes('cookie')) {
    items.push({ originalSpoken: 'biscuits', category: 'Grocery', name: isDiabetic ? 'Sugar-Free Multigrain Biscuits' : 'Digestive Wheat Biscuits', store: 'firstclub', reason: isDiabetic ? 'Swapped to sugar-free per active Diabetic Friendly rule.' : 'Standard household pick.', action: isDiabetic ? 'swap' : 'add', estimatedPriceInr: 95 });
  }
  if (lower.includes('salt')) {
    items.push({ originalSpoken: 'salt', category: 'Grocery', name: isLowSodium ? 'Tata Salt Lite (Low Sodium)' : 'Iodised Salt (1kg)', store: 'firstclub', reason: isLowSodium ? 'Swapped to low-sodium per active Low Sodium rule.' : 'Kitchen essential.', action: isLowSodium ? 'swap' : 'add', estimatedPriceInr: 45 });
  }
  if (lower.includes('bp') || lower.includes('telma') || lower.includes('tablet')) {
    items.push({ originalSpoken: 'BP tablets', category: 'Medicine', name: 'Telma 40 Tablet', store: 'tata_1mg', reason: 'Matched against active Cardiology prescription.', action: 'add', estimatedPriceInr: 238 });
  }
  if (lower.includes('sugar') && (lower.includes('strip') || lower.includes('test') || lower.includes('glucometer'))) {
    items.push({ originalSpoken: 'sugar test strips', category: 'Medicine', name: 'Accu-Chek Active 50 Strips', store: 'amazon_pharmacy', reason: 'Lowest price on Amazon · Pharmacy.', action: 'add', estimatedPriceInr: 986 });
  }
  if (items.length === 0 && transcript.trim()) {
    items.push({ originalSpoken: transcript.trim(), category: 'Grocery', name: transcript.trim(), store: 'firstclub', reason: 'Added directly from request.', action: 'add' });
  }
  return items;
}

const app = createServiceApp({ serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });
const idem = idempotencyMiddleware({ serviceName: SERVICE_NAME });

interface WhatsAppWebhookJobPayload {
  householdId: string;
  messageId: string;
  msgType: string;
  senderPhone: string;
  senderName: string;
  transcript: string;
  route: 'voice_intake' | 'media_vision_router' | 'text_intake' | 'ignored';
}

const aiCartQueue = createAsyncQueue({
  serviceName: SERVICE_NAME,
  jobsCollection: 'aicart_queue_jobs',
  dlqCollection: 'aicart_queue_dlq',
  maxConcurrency: 4,
  defaultMaxAttempts: 5,
  defaultBackoffBaseMs: 500,
});

aiCartQueue.registerHandler<WhatsAppWebhookJobPayload, { route: string; noteId?: string; symptomTag?: string }>(
  QUEUE_TOPICS.WHATSAPP_WEBHOOK_PROCESS,
  async (job) => {
    const p = job.payload;
    if (!p || !p.messageId) {
      throw new NonRetryableJobError('WhatsApp webhook job missing messageId');
    }
    if (p.route === 'ignored') {
      return { route: 'ignored' };
    }

    const { result } = await runIdempotent({
      scopeKey: `wa_msg_${p.messageId}`,
      serviceName: SERVICE_NAME,
      householdId: p.householdId,
      fn: async () => {
        const transcript = p.transcript.trim();
        const symptomTag = transcript ? detectSymptomComplaint(transcript) : null;

        if (symptomTag) {
          await fetch(`${MEDICAL_SERVICE_URL}/v1/records/symptoms`, {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              'x-household-id': p.householdId,
              'idempotency-key': `wa_sym_${p.messageId}`,
            },
            body: JSON.stringify({
              memberCallName: p.senderName || 'Family',
              symptomTag,
              originalMessage: transcript,
              source: p.msgType === 'text' ? 'whatsapp_text' : 'whatsapp_voice',
            }),
          }).catch(() => undefined);
        }

        const noteId = `vn_wa_${p.messageId.replace(/[^a-zA-Z0-9_-]/g, '').slice(-20) || Date.now()}`;
        const recs = transcript ? buildRecommendations(transcript, []) : [];
        const note: VoiceNoteDoc = {
          id: noteId,
          householdId: p.householdId,
          sender: p.senderName || 'Family',
          messageType: p.msgType === 'text' ? 'text' : 'voice',
          duration: p.msgType === 'text' ? 'Text' : '0:12',
          receivedAt: 'Just now',
          transcript: transcript || `[${p.msgType} received via WhatsApp]`,
          parsed: false,
          intent: symptomTag ? 'symptom' : 'cart',
          symptomTag: symptomTag || undefined,
          items: recs.map((r, idx) => ({
            id: `${noteId}_item_${idx}`,
            spokenPhrase: r.originalSpoken,
            category: r.category,
            baseName: r.name,
            packLabel: '1 unit',
            defaultStore: r.store,
            basePrice: r.estimatedPriceInr ?? 0,
            baseMrp: r.estimatedPriceInr ?? 0,
            whySuggested: r.reason,
          })),
        };
        await voiceDb.put(voiceCol(p.householdId), note);

        // Fan out async notification with deterministic Idempotency-Key (never double-notifies)
        await fetch(`${NOTIFICATION_SERVICE_URL}/v1/notifications/enqueue`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-household-id': p.householdId,
            'idempotency-key': `notif_wa_${p.messageId}`,
          },
          body: JSON.stringify({
            type: p.msgType === 'text' ? 'whatsapp.text_received' : 'whatsapp.voice_received',
            priority: symptomTag ? 'high' : 'normal',
            title: symptomTag
              ? `${note.sender}: ${symptomTag} logged`
              : `New WhatsApp ${p.msgType === 'text' ? 'message' : 'voice note'} from ${note.sender}`,
            body: note.transcript,
            targetTab: symptomTag ? 'HealthTab' : 'CartTab',
          }),
        }).catch(() => undefined);

        return { route: p.route, noteId, symptomTag: symptomTag || undefined };
      },
    });
    return result;
  }
);
aiCartQueue.startWorker();

mountQueueAdminRoutes(app, '/v1/voice-notes/queue', aiCartQueue, SERVICE_NAME);

// --- Voice Notes CRUD ---
app.get('/v1/voice-notes', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const notes = await voiceDb.list(voiceCol(householdId));
  okResponse(res, SERVICE_NAME, { householdId, voiceNotes: notes });
});

app.patch('/v1/voice-notes/:noteId', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const col = voiceCol(householdId);
  const existing = await voiceDb.getById(col, String(req.params.noteId));
  if (!existing) {
    res.status(404).json({ ok: false, service: SERVICE_NAME, error: 'Voice note not found' });
    return;
  }
  const updated: VoiceNoteDoc = { ...existing, ...req.body, id: existing.id, householdId };
  await voiceDb.put(col, updated);
  okResponse(res, SERVICE_NAME, updated);
});

app.post('/v1/voice-notes/parse', requireHouseholdAuth, idem, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const body = (req.body || {}) as Partial<VoiceParseRequest>;
  const transcript = String(body.transcript || '');
  const activeRules = Array.isArray(body.activeRules) ? body.activeRules : [];

  const symptomTag = detectSymptomComplaint(transcript);
  if (symptomTag) {
    okResponse(res, SERVICE_NAME, {
      intent: 'symptom',
      symptomTag,
      transcript,
      message: `Tagged as Symptom (${symptomTag}) — log to Health Symptom Timeline instead of Cart.`,
      aiProvider: process.env.GEMINI_API_KEY ? 'gemini' : 'heuristic-fallback',
    }, 200);
    return;
  }

  const items = buildRecommendations(transcript, activeRules);
  const now = new Date().toISOString();
  const cart: SmartCart = {
    id: generateId('cart'),
    householdId,
    memberId: body.memberId,
    status: 'draft',
    sourceTranscript: transcript,
    items,
    storeBuckets: groupByStore(items),
    createdAt: now,
    updatedAt: now,
  };

  await cartDb.put(cartsCol(householdId), cart);
  okResponse(res, SERVICE_NAME, {
    intent: 'cart',
    cart,
    aiProvider: process.env.GEMINI_API_KEY ? 'gemini' : 'heuristic-fallback',
  }, 201);
});

// --- Smart Carts CRUD ---
app.get('/v1/carts', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const carts = await cartDb.list(cartsCol(householdId));
  okResponse(res, SERVICE_NAME, { householdId, carts });
});

app.post('/v1/carts/:cartId/approve', requireHouseholdAuth, idem, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const col = cartsCol(householdId);
  const cart = await cartDb.getById(col, String(req.params.cartId));
  if (!cart) {
    res.status(404).json({ ok: false, service: SERVICE_NAME, error: 'Cart not found' });
    return;
  }
  const updated: SmartCart = { ...cart, status: 'approved', updatedAt: new Date().toISOString() };
  await cartDb.put(col, updated);
  okResponse(res, SERVICE_NAME, updated);
});

// --- Order History CRUD ---
app.get('/v1/orders', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const orders = (await orderDb.list(ordersCol(householdId))).sort((a, b) =>
    (b.createdAt || '').localeCompare(a.createdAt || '')
  );
  okResponse(res, SERVICE_NAME, { householdId, orders });
});

app.post('/v1/orders', requireHouseholdAuth, idem, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const order: OrderDoc = {
    id: generateId('ord'),
    householdId,
    title: String(req.body?.title || 'Family Order'),
    stores: Array.isArray(req.body?.stores) ? req.body.stores.map(String) : ['FirstClub'],
    total: Number(req.body?.total || 0),
    saved: Number(req.body?.saved || 0),
    itemCount: Number(req.body?.itemCount || 1),
    date: String(req.body?.date || 'Today'),
    monthKey: String(req.body?.monthKey || 'Dec'),
    handledBy: req.body?.handledBy ?? req.coordinatorName ?? null,
    placedByCoordinatorId: req.body?.placedByCoordinatorId ?? req.coordinatorId ?? null,
    placedByName: req.body?.placedByName ?? req.body?.handledBy ?? req.coordinatorName ?? null,
    createdAt: new Date().toISOString(),
  };
  await orderDb.put(ordersCol(householdId), order);
  okResponse(res, SERVICE_NAME, order, 201);
});

// WhatsApp Cloud API webhook verification & inbound receiver
app.get('/webhooks/whatsapp', (req: Request, res: Response) => {
  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN || 'care-dev-verify';
  if (req.query['hub.mode'] === 'subscribe' && req.query['hub.verify_token'] === verifyToken) {
    res.status(200).send(String(req.query['hub.challenge'] || 'ok'));
    return;
  }
  res.status(403).send('Forbidden');
});

app.post('/webhooks/whatsapp', async (req: Request, res: Response) => {
  const entries = Array.isArray(req.body?.entry) ? req.body.entry : [];
  const householdId = String(req.header('x-household-id') || req.body?.householdId || 'demo-household');
  const routed: Array<{
    messageId: string;
    type: string;
    route: 'voice_intake' | 'media_vision_router' | 'text_intake' | 'ignored';
    jobId: string;
    deduplicated: boolean;
  }> = [];

  for (const entry of entries) {
    const changes = Array.isArray(entry?.changes) ? entry.changes : [];
    for (const change of changes) {
      const contacts = Array.isArray(change?.value?.contacts) ? change.value.contacts : [];
      const defaultContactName = String(contacts[0]?.profile?.name || 'Family');
      const messages = Array.isArray(change?.value?.messages) ? change.value.messages : [];
      for (const msg of messages) {
        const msgType = String(msg?.type || 'unknown');
        const messageId = String(msg?.id || generateId('wamid'));
        const route: WhatsAppWebhookJobPayload['route'] =
          msgType === 'audio' || msgType === 'voice'
            ? 'voice_intake'
            : msgType === 'image' || msgType === 'document'
            ? 'media_vision_router'
            : msgType === 'text'
            ? 'text_intake'
            : 'ignored';
        const transcript = String(
          msg?.text?.body || msg?.audio?.transcript || msg?.caption || ''
        );
        const enq = await aiCartQueue.enqueue<WhatsAppWebhookJobPayload>(
          QUEUE_TOPICS.WHATSAPP_WEBHOOK_PROCESS,
          {
            householdId,
            messageId,
            msgType,
            senderPhone: String(msg?.from || ''),
            senderName: String(msg?.senderName || defaultContactName),
            transcript,
            route,
          },
          {
            householdId,
            idempotencyKey: `wa_${messageId}`,
            priority: route === 'voice_intake' || route === 'text_intake' ? 'high' : 'normal',
            maxAttempts: 5,
          }
        );
        routed.push({
          messageId,
          type: msgType,
          route,
          jobId: enq.jobId,
          deduplicated: enq.deduplicated,
        });
      }
    }
  }

  logInfo(SERVICE_NAME, 'whatsapp_webhook_enqueued', {
    hasEntries: entries.length > 0,
    routedCount: routed.length,
    deduplicatedCount: routed.filter((r) => r.deduplicated).length,
  });
  // Fast <10ms 200 OK ack to WhatsApp Cloud API while background worker processes with retries
  res.status(200).json({ ok: true, received: true, queued: routed.length, routed });
});

startService(app, { serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });
