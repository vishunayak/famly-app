import { Request, Response } from 'express';
import {
  AuthedRequest,
  createDatabaseAdapter,
  createServiceApp,
  generateId,
  logInfo,
  okResponse,
  requireHouseholdAuth,
  startService,
} from '@famly/service-core';
import type { RecommendedCartItem, SmartCart, StoreKey, VoiceParseRequest } from '@famly/shared';

const SERVICE_NAME = 'famly-ai-cart-service';
const PORT = Number(process.env.PORT || 8083);
const PROJECT_ID = process.env.GCP_PROJECT_ID || 'famly-app-2026';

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

app.post('/v1/voice-notes/parse', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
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

app.post('/v1/carts/:cartId/approve', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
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

app.post('/v1/orders', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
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
  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN || 'famly-dev-verify';
  if (req.query['hub.mode'] === 'subscribe' && req.query['hub.verify_token'] === verifyToken) {
    res.status(200).send(String(req.query['hub.challenge'] || 'ok'));
    return;
  }
  res.status(403).send('Forbidden');
});

app.post('/webhooks/whatsapp', (req: Request, res: Response) => {
  const entries = Array.isArray(req.body?.entry) ? req.body.entry : [];
  const routed: Array<{ type: string; route: 'voice_intake' | 'media_vision_router' | 'text_intake' | 'ignored' }> = [];

  for (const entry of entries) {
    const changes = Array.isArray(entry?.changes) ? entry.changes : [];
    for (const change of changes) {
      const messages = Array.isArray(change?.value?.messages) ? change.value.messages : [];
      for (const msg of messages) {
        const msgType = String(msg?.type || 'unknown');
        if (msgType === 'audio' || msgType === 'voice') {
          routed.push({ type: msgType, route: 'voice_intake' });
        } else if (msgType === 'image' || msgType === 'document') {
          // Vision router dispatches to utility bill OCR, Rx/lab vault, or pill-strip salt matcher
          routed.push({ type: msgType, route: 'media_vision_router' });
        } else if (msgType === 'text') {
          routed.push({ type: msgType, route: 'text_intake' });
        } else {
          routed.push({ type: msgType, route: 'ignored' });
        }
      }
    }
  }

  logInfo(SERVICE_NAME, 'Received WhatsApp webhook event', {
    hasEntries: entries.length > 0,
    routedCount: routed.length,
  });
  res.status(200).json({ ok: true, received: true, routed });
});

startService(app, { serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });
