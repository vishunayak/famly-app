import { Request, Response } from 'express';
import {
  AuthedRequest,
  createDatabaseAdapter,
  createServiceApp,
  generateId,
  isSeedDataEnabled,
  logInfo,
  okResponse,
  requireHouseholdAuth,
  startService,
} from '@famly/service-core';
import type { RecommendedCartItem, SmartCart, StoreKey, VoiceParseRequest } from '@famly/shared';

const SERVICE_NAME = 'famly-ai-cart-service';
const PORT = Number(process.env.PORT || 8083);
const PROJECT_ID = process.env.GCP_PROJECT_ID || 'famly-app-2026';

// Cloud-agnostic repository (set DB_PROVIDER=firestore for emulator or GCP Firestore)
const cartDb = createDatabaseAdapter<SmartCart>();
const seededHouseholds = new Set<string>();
const cartsCol = (householdId: string) => `households/${householdId}/carts`;

function groupByStore(items: RecommendedCartItem[]): Record<StoreKey, RecommendedCartItem[]> {
  return {
    tata_1mg: items.filter((i) => i.store === 'tata_1mg'),
    amazon_pharmacy: items.filter((i) => i.store === 'amazon_pharmacy'),
    firstclub: items.filter((i) => i.store === 'firstclub'),
  };
}

async function ensureSeeded(householdId: string): Promise<void> {
  if (seededHouseholds.has(householdId)) return;
  seededHouseholds.add(householdId);
  if (!isSeedDataEnabled()) return;

  const existing = await cartDb.list(cartsCol(householdId));
  if (existing.length > 0) return;

  const now = new Date().toISOString();
  const seedItems: RecommendedCartItem[] = [
    { originalSpoken: 'BP tablets', category: 'Medicine', name: 'Telmisartan 40mg (Strip of 15)', store: 'tata_1mg', reason: 'Matched against active Cardiology prescription.', action: 'add', estimatedPriceInr: 238 },
    { originalSpoken: 'sugar test strips', category: 'Medicine', name: 'Accu-Chek Active Test Strips (50)', store: 'amazon_pharmacy', reason: 'Lowest price on Amazon · Pharmacy.', action: 'add', estimatedPriceInr: 986 },
    { originalSpoken: 'salt', category: 'Grocery', name: 'Tata Salt Lite (Low Sodium)', store: 'firstclub', reason: 'Swapped to low-sodium per BP / Low Sodium care rule.', action: 'swap', estimatedPriceInr: 45 },
  ];
  await cartDb.put(cartsCol(householdId), {
    id: 'cart_seed_1',
    householdId,
    status: 'draft',
    sourceTranscript: 'Send BP tablets, sugar test strips, and low sodium salt',
    items: seedItems,
    storeBuckets: groupByStore(seedItems),
    createdAt: now,
    updatedAt: now,
  });
}

function buildRecommendations(transcript: string, activeRules: string[]): RecommendedCartItem[] {
  const lower = transcript.toLowerCase();
  const rulesLower = activeRules.map((r) => r.toLowerCase());
  const isDiabetic = rulesLower.some((r) => r.includes('diabet') || r.includes('sugar'));
  const isLowSodium = rulesLower.some((r) => r.includes('sodium') || r.includes('bp'));

  const items: RecommendedCartItem[] = [];

  if (lower.includes('milk')) {
    items.push({
      originalSpoken: 'milk',
      category: 'Grocery',
      name: isDiabetic ? 'Double Toned Low-Fat Milk (1L)' : 'Toned Fresh Milk (1L)',
      store: 'firstclub',
      reason: isDiabetic ? 'Swapped to lower fat for diabetic care rule.' : 'Best value daily staple.',
      action: isDiabetic ? 'swap' : 'add',
      estimatedPriceInr: 68,
    });
  }
  if (lower.includes('biscuit') || lower.includes('cookie')) {
    items.push({
      originalSpoken: 'biscuits',
      category: 'Grocery',
      name: isDiabetic ? 'Sugar-Free Multigrain Biscuits' : 'Digestive Wheat Biscuits',
      store: 'firstclub',
      reason: isDiabetic ? 'Swapped to sugar-free per active Diabetic Friendly rule.' : 'Standard household pick.',
      action: isDiabetic ? 'swap' : 'add',
      estimatedPriceInr: 95,
    });
  }
  if (lower.includes('salt')) {
    items.push({
      originalSpoken: 'salt',
      category: 'Grocery',
      name: isLowSodium ? 'Tata Salt Lite (Low Sodium)' : 'Iodised Salt (1kg)',
      store: 'firstclub',
      reason: isLowSodium ? 'Swapped to low-sodium per active Low Sodium rule.' : 'Kitchen essential.',
      action: isLowSodium ? 'swap' : 'add',
      estimatedPriceInr: 45,
    });
  }
  if (lower.includes('bp') || lower.includes('telma') || lower.includes('tablet')) {
    items.push({
      originalSpoken: 'BP tablets',
      category: 'Medicine',
      name: 'Telmisartan 40mg (Strip of 15)',
      store: 'tata_1mg',
      reason: 'Matched against active Cardiology prescription.',
      action: 'add',
      estimatedPriceInr: 238,
    });
  }
  if (lower.includes('sugar') && (lower.includes('strip') || lower.includes('test') || lower.includes('glucometer'))) {
    items.push({
      originalSpoken: 'sugar test strips',
      category: 'Medicine',
      name: 'Accu-Chek Active Test Strips (50)',
      store: 'amazon_pharmacy',
      reason: 'Lowest price on Amazon · Pharmacy.',
      action: 'add',
      estimatedPriceInr: 986,
    });
  }

  if (items.length === 0 && transcript.trim()) {
    items.push({
      originalSpoken: transcript.trim(),
      category: 'Grocery',
      name: transcript.trim(),
      store: 'firstclub',
      reason: 'Added directly from voice note transcript.',
      action: 'add',
    });
  }

  return items;
}

const app = createServiceApp({ serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });

app.post('/v1/voice-notes/parse', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  await ensureSeeded(householdId);
  const body = (req.body || {}) as Partial<VoiceParseRequest>;
  const transcript = String(body.transcript || '');
  const activeRules = Array.isArray(body.activeRules) ? body.activeRules : [];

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
    cart,
    aiProvider: process.env.GEMINI_API_KEY ? 'gemini' : 'heuristic-fallback',
  }, 201);
});

app.get('/v1/carts', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  await ensureSeeded(householdId);
  const carts = await cartDb.list(cartsCol(householdId));
  okResponse(res, SERVICE_NAME, { householdId, carts });
});

app.post('/v1/carts/:cartId/approve', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  await ensureSeeded(householdId);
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

// WhatsApp Cloud API webhook verification
app.get('/webhooks/whatsapp', (req: Request, res: Response) => {
  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN || 'famly-dev-verify';
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === verifyToken) {
    res.status(200).send(String(challenge || 'ok'));
    return;
  }
  res.status(403).send('Forbidden');
});

// WhatsApp Cloud API inbound webhook receiver
app.post('/webhooks/whatsapp', (req: Request, res: Response) => {
  logInfo(SERVICE_NAME, 'Received WhatsApp webhook event', {
    hasEntries: Array.isArray(req.body?.entry),
  });
  res.status(200).json({ ok: true, received: true });
});

startService(app, { serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });
