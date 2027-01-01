import { Response } from 'express';
import {
  AuthedRequest,
  createDatabaseAdapter,
  createServiceApp,
  generateId,
  idempotencyMiddleware,
  okResponse,
  requireHouseholdAuth,
  startService,
} from '@app/service-core';
import {
  getBrandConfig,
  type CareRule,
  type FamilyMember,
  type HouseholdBill,
  type HouseholdCoordinator,
  type HouseholdInvite,
  type PublicShareRecord,
  type UtilityAccount,
} from '@app/shared';

const brand = getBrandConfig();
const SERVICE_NAME = `${brand.servicePrefix}-family-service`;
const PORT = Number(process.env.PORT || 8081);
const PROJECT_ID = brand.projectId;

const memberDb = createDatabaseAdapter<FamilyMember>();
const ruleDb = createDatabaseAdapter<CareRule>();
const coordinatorDb = createDatabaseAdapter<HouseholdCoordinator>();
const inviteDb = createDatabaseAdapter<HouseholdInvite>();
const billDb = createDatabaseAdapter<HouseholdBill>();
const utilityAccountDb = createDatabaseAdapter<UtilityAccount>();
const publicShareDb = createDatabaseAdapter<PublicShareRecord & { id: string }>();

const membersCol = (householdId: string) => `households/${householdId}/members`;
const rulesCol = (householdId: string) => `households/${householdId}/rules`;
const coordinatorsCol = (householdId: string) => `households/${householdId}/coordinators`;
const invitesCol = (householdId: string) => `households/${householdId}/invites`;
const billsCol = (householdId: string) => `households/${householdId}/bills`;
const utilityAccountsCol = (householdId: string) => `households/${householdId}/utility_accounts`;
const PUBLIC_SHARES_COL = 'public_shares';

function generateShareToken(): string {
  const chars = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 24; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function generateInviteCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

const app = createServiceApp({ serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });
app.use(idempotencyMiddleware({ serviceName: SERVICE_NAME }));

app.get('/v1/family', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const members = await memberDb.list(membersCol(householdId));
  okResponse(res, SERVICE_NAME, { householdId, members });
});

app.post('/v1/family', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const now = new Date().toISOString();
  const member: FamilyMember = {
    id: generateId('mem'),
    householdId,
    callName: String(req.body?.callName || req.body?.fullName || 'Member'),
    fullName: String(req.body?.fullName || req.body?.callName || 'Family Member'),
    relationTag: req.body?.relationTag || 'Other',
    phone: String(req.body?.phone || ''),
    age: String(req.body?.age || ''),
    bloodGroup: String(req.body?.bloodGroup || ''),
    pinCode: String(req.body?.pinCode || ''),
    conditions: String(req.body?.conditions || ''),
    allergies: String(req.body?.allergies || ''),
    whatsappLinked: Boolean(req.body?.whatsappLinked ?? false),
    emergencyContact: req.body?.emergencyContact ? String(req.body.emergencyContact) : undefined,
    addedByCoordinatorId: req.body?.addedByCoordinatorId
      ? String(req.body.addedByCoordinatorId)
      : req.coordinatorId,
    addedByName: req.body?.addedByName ? String(req.body.addedByName) : req.coordinatorName,
    createdAt: now,
    updatedAt: now,
  };
  await memberDb.put(membersCol(householdId), member);
  okResponse(res, SERVICE_NAME, member, 201);
});

app.patch('/v1/family/:memberId', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const existing = await memberDb.getById(membersCol(householdId), String(req.params.memberId));
  if (!existing) {
    res.status(404).json({ ok: false, service: SERVICE_NAME, error: 'Member not found' });
    return;
  }
  const updated: FamilyMember = {
    ...existing,
    ...req.body,
    id: existing.id,
    householdId,
    updatedAt: new Date().toISOString(),
  };
  await memberDb.put(membersCol(householdId), updated);
  okResponse(res, SERVICE_NAME, updated);
});

app.delete('/v1/family/:memberId', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const deleted = await memberDb.delete(membersCol(householdId), String(req.params.memberId));
  if (!deleted) {
    res.status(404).json({ ok: false, service: SERVICE_NAME, error: 'Member not found' });
    return;
  }
  okResponse(res, SERVICE_NAME, { deleted: true, memberId: req.params.memberId });
});

app.get('/v1/rules', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const rules = await ruleDb.list(rulesCol(householdId));
  okResponse(res, SERVICE_NAME, { householdId, rules });
});

app.post('/v1/rules', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const rule: CareRule = {
    id: generateId('rule'),
    householdId,
    memberId: req.body?.memberId,
    label: String(req.body?.label || 'Custom Rule'),
    description: String(req.body?.description || ''),
    active: Boolean(req.body?.active ?? true),
    createdAt: new Date().toISOString(),
  };
  await ruleDb.put(rulesCol(householdId), rule);
  okResponse(res, SERVICE_NAME, rule, 201);
});

// --- Multi-Coordinator Management (1 Owner + N Co-Coordinators) ---
app.get('/v1/coordinators', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const [coordinators, invites] = await Promise.all([
    coordinatorDb.list(coordinatorsCol(householdId)),
    inviteDb.list(invitesCol(householdId)),
  ]);
  const pendingInvites = invites.filter((i) => i.status === 'pending');
  okResponse(res, SERVICE_NAME, { householdId, coordinators, pendingInvites });
});

app.post('/v1/coordinators/invites', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const existingCoords = await coordinatorDb.list(coordinatorsCol(householdId));
  const owner = existingCoords.find((c) => c.role === 'owner');
  if (owner && req.coordinatorId && req.coordinatorId !== owner.id) {
    res.status(403).json({
      ok: false,
      service: SERVICE_NAME,
      error: 'Only the Nest owner can invite new co-coordinators',
    });
    return;
  }

  const now = new Date();
  const expires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const invite: HouseholdInvite = {
    id: generateId('inv'),
    householdId,
    code: generateInviteCode(),
    invitedName: req.body?.invitedName ? String(req.body.invitedName).trim() : undefined,
    invitedPhone: req.body?.invitedPhone ? String(req.body.invitedPhone).trim() : undefined,
    createdByCoordinatorId: req.coordinatorId || owner?.id || 'owner',
    createdAt: now.toISOString(),
    expiresAt: expires.toISOString(),
    status: 'pending',
  };
  await inviteDb.put(invitesCol(householdId), invite);
  okResponse(res, SERVICE_NAME, invite, 201);
});

app.post('/v1/coordinators/join', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const code = String(req.body?.code || '').trim().toUpperCase();
  const name = String(req.body?.name || '').trim();
  const phone = String(req.body?.phone || '').trim();

  if (!code || !name) {
    res.status(400).json({ ok: false, service: SERVICE_NAME, error: 'Invite code and name are required' });
    return;
  }

  const invites = await inviteDb.list(invitesCol(householdId));
  const match = invites.find((i) => i.status === 'pending' && i.code.toUpperCase() === code);
  if (!match) {
    res.status(404).json({ ok: false, service: SERVICE_NAME, error: 'Invalid or expired invite code' });
    return;
  }
  if (new Date(match.expiresAt).getTime() < Date.now()) {
    res.status(410).json({ ok: false, service: SERVICE_NAME, error: 'Invite code has expired' });
    return;
  }

  const now = new Date().toISOString();
  const coordinator: HouseholdCoordinator = {
    id: generateId('coord'),
    householdId,
    name,
    phone,
    role: 'coordinator',
    relationLabel: req.body?.relationLabel ? String(req.body.relationLabel).trim() : 'Sibling',
    status: 'active',
    invitedByCoordinatorId: match.createdByCoordinatorId,
    joinedAt: now,
    createdAt: now,
    updatedAt: now,
  };
  await coordinatorDb.put(coordinatorsCol(householdId), coordinator);
  await inviteDb.put(invitesCol(householdId), {
    ...match,
    status: 'accepted',
    acceptedByCoordinatorId: coordinator.id,
  });
  okResponse(res, SERVICE_NAME, { coordinator, householdId }, 201);
});

app.delete('/v1/coordinators/invites/:inviteId', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const col = invitesCol(householdId);
  const existing = await inviteDb.getById(col, String(req.params.inviteId));
  if (!existing) {
    res.status(404).json({ ok: false, service: SERVICE_NAME, error: 'Invite not found' });
    return;
  }
  await inviteDb.put(col, { ...existing, status: 'revoked' });
  okResponse(res, SERVICE_NAME, { revoked: true, inviteId: existing.id });
});

app.patch('/v1/coordinators/:coordinatorId', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const col = coordinatorsCol(householdId);
  const all = await coordinatorDb.list(col);
  const target = all.find((c) => c.id === String(req.params.coordinatorId));
  if (!target) {
    res.status(404).json({ ok: false, service: SERVICE_NAME, error: 'Coordinator not found' });
    return;
  }
  const owner = all.find((c) => c.role === 'owner');
  if (
    req.coordinatorId &&
    req.coordinatorId !== target.id &&
    owner &&
    req.coordinatorId !== owner.id
  ) {
    res.status(403).json({
      ok: false,
      service: SERVICE_NAME,
      error: 'Only the Nest owner or the coordinator themselves can update their share/budget',
    });
    return;
  }

  let plannedSharePct = target.plannedSharePct ?? null;
  if (req.body && 'plannedSharePct' in req.body) {
    if (req.body.plannedSharePct === null || req.body.plannedSharePct === '') {
      plannedSharePct = null;
    } else {
      const val = Number(req.body.plannedSharePct);
      if (!Number.isFinite(val) || val < 0 || val > 100) {
        res.status(400).json({ ok: false, service: SERVICE_NAME, error: 'plannedSharePct must be between 0 and 100' });
        return;
      }
      plannedSharePct = Math.round(val);
    }
  }

  let monthlyBudgetInr = target.monthlyBudgetInr ?? null;
  if (req.body && 'monthlyBudgetInr' in req.body) {
    if (req.body.monthlyBudgetInr === null || req.body.monthlyBudgetInr === '') {
      monthlyBudgetInr = null;
    } else {
      const val = Number(req.body.monthlyBudgetInr);
      if (!Number.isFinite(val) || val < 0) {
        res.status(400).json({ ok: false, service: SERVICE_NAME, error: 'monthlyBudgetInr must be 0 or greater' });
        return;
      }
      monthlyBudgetInr = Math.round(val);
    }
  }

  const updated: HouseholdCoordinator = {
    ...target,
    plannedSharePct,
    monthlyBudgetInr,
    updatedAt: new Date().toISOString(),
  };
  await coordinatorDb.put(col, updated);
  okResponse(res, SERVICE_NAME, updated);
});

app.delete('/v1/coordinators/:coordinatorId', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const col = coordinatorsCol(householdId);
  const all = await coordinatorDb.list(col);
  const owner = all.find((c) => c.role === 'owner');
  if (owner && req.coordinatorId && req.coordinatorId !== owner.id) {
    res.status(403).json({
      ok: false,
      service: SERVICE_NAME,
      error: 'Only the Nest owner can remove co-coordinators',
    });
    return;
  }
  const target = all.find((c) => c.id === String(req.params.coordinatorId));
  if (!target) {
    res.status(404).json({ ok: false, service: SERVICE_NAME, error: 'Coordinator not found' });
    return;
  }
  if (target.role === 'owner') {
    res.status(400).json({ ok: false, service: SERVICE_NAME, error: 'The Nest owner cannot be removed' });
    return;
  }
  await coordinatorDb.delete(col, target.id);
  okResponse(res, SERVICE_NAME, { deleted: true, coordinatorId: target.id });
});

// --- Household Bills & Bookings (Zero in-app payments; coordinator pays via own UPI/bank) ---
// Save-Once Utility Accounts (must be declared before /v1/bills/:billId)
app.get('/v1/bills/accounts', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const accounts = await utilityAccountDb.list(utilityAccountsCol(householdId));
  okResponse(res, SERVICE_NAME, { householdId, accounts });
});

app.post('/v1/bills/accounts', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const now = new Date().toISOString();
  const account: UtilityAccount = {
    id: req.body?.id ? String(req.body.id) : generateId('uacc'),
    householdId,
    memberId: req.body?.memberId ? String(req.body.memberId) : undefined,
    category: req.body?.category || 'other',
    providerKey: String(req.body?.providerKey || 'other'),
    providerName: String(req.body?.providerName || 'Home Bill'),
    label: req.body?.label ? String(req.body.label) : undefined,
    consumerNumber: req.body?.consumerNumber ? String(req.body.consumerNumber) : undefined,
    bookingPhone: req.body?.bookingPhone ? String(req.body.bookingPhone) : undefined,
    pinCode: req.body?.pinCode ? String(req.body.pinCode) : undefined,
    cycleDays:
      req.body?.cycleDays === null || req.body?.cycleDays === undefined
        ? null
        : Number(req.body.cycleDays),
    lastPaidDate: req.body?.lastPaidDate ? String(req.body.lastPaidDate) : undefined,
    lastPaidAmountInr:
      req.body?.lastPaidAmountInr === null || req.body?.lastPaidAmountInr === undefined
        ? undefined
        : Number(req.body.lastPaidAmountInr),
    createdAt: now,
    updatedAt: now,
  };
  await utilityAccountDb.put(utilityAccountsCol(householdId), account);
  okResponse(res, SERVICE_NAME, account, 201);
});

app.patch('/v1/bills/accounts/:accountId', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const col = utilityAccountsCol(householdId);
  const existing = await utilityAccountDb.getById(col, String(req.params.accountId));
  if (!existing) {
    res.status(404).json({ ok: false, service: SERVICE_NAME, error: 'Utility account not found' });
    return;
  }
  const updated: UtilityAccount = {
    ...existing,
    ...req.body,
    id: existing.id,
    householdId,
    updatedAt: new Date().toISOString(),
  };
  await utilityAccountDb.put(col, updated);
  okResponse(res, SERVICE_NAME, updated);
});

app.delete('/v1/bills/accounts/:accountId', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const deleted = await utilityAccountDb.delete(utilityAccountsCol(householdId), String(req.params.accountId));
  if (!deleted) {
    res.status(404).json({ ok: false, service: SERVICE_NAME, error: 'Utility account not found' });
    return;
  }
  okResponse(res, SERVICE_NAME, { deleted: true, accountId: req.params.accountId });
});

app.get('/v1/bills', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const bills = await billDb.list(billsCol(householdId));
  okResponse(res, SERVICE_NAME, { householdId, bills });
});

app.post('/v1/bills', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const now = new Date().toISOString();
  const bill: HouseholdBill = {
    id: req.body?.id ? String(req.body.id) : generateId('bill'),
    householdId,
    memberId: req.body?.memberId ? String(req.body.memberId) : undefined,
    utilityAccountId: req.body?.utilityAccountId ? String(req.body.utilityAccountId) : null,
    category: req.body?.category || 'other',
    title: String(req.body?.title || 'Home Bill'),
    providerKey: req.body?.providerKey ? String(req.body.providerKey) : null,
    provider: String(req.body?.provider || ''),
    consumerNumber: req.body?.consumerNumber ? String(req.body.consumerNumber) : undefined,
    bookingPhone: req.body?.bookingPhone ? String(req.body.bookingPhone) : undefined,
    dueDate: req.body?.dueDate ? String(req.body.dueDate) : undefined,
    currentAmountInr:
      req.body?.currentAmountInr === null || req.body?.currentAmountInr === undefined
        ? null
        : Number(req.body.currentAmountInr),
    status: req.body?.status === 'paid' ? 'paid' : 'upcoming',
    source: req.body?.source || 'manual',
    rawSnippet: req.body?.rawSnippet ? String(req.body.rawSnippet) : undefined,
    claimedByCoordinatorId: req.body?.claimedByCoordinatorId ?? null,
    claimedByName: req.body?.claimedByName ?? null,
    paidByCoordinatorId: req.body?.paidByCoordinatorId ?? null,
    paidByName: req.body?.paidByName ?? null,
    paidMonthKey: req.body?.paidMonthKey ?? null,
    paidViaNote: req.body?.paidViaNote ?? null,
    createdAt: now,
    updatedAt: now,
  };
  await billDb.put(billsCol(householdId), bill);
  okResponse(res, SERVICE_NAME, bill, 201);
});

app.patch('/v1/bills/:billId', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const col = billsCol(householdId);
  const existing = await billDb.getById(col, String(req.params.billId));
  if (!existing) {
    res.status(404).json({ ok: false, service: SERVICE_NAME, error: 'Bill not found' });
    return;
  }
  const updated: HouseholdBill = {
    ...existing,
    ...req.body,
    id: existing.id,
    householdId,
    updatedAt: new Date().toISOString(),
  };
  await billDb.put(col, updated);
  okResponse(res, SERVICE_NAME, updated);
});

app.delete('/v1/bills/:billId', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const deleted = await billDb.delete(billsCol(householdId), String(req.params.billId));
  if (!deleted) {
    res.status(404).json({ ok: false, service: SERVICE_NAME, error: 'Bill not found' });
    return;
  }
  okResponse(res, SERVICE_NAME, { deleted: true, billId: req.params.billId });
});

// --- Public Tokenized Shares (/er/<token>, /brief/<token>, /nest/<token>) ---
// Strictly stores a pre-redacted snapshot under an unguessable token (zero private household reads).
app.get('/v1/shares', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const all = await publicShareDb.list(PUBLIC_SHARES_COL);
  const shares = all.filter((s) => s.householdId === householdId && s.active);
  okResponse(res, SERVICE_NAME, { householdId, shares });
});

app.post('/v1/shares', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const token =
    typeof req.body?.token === 'string' && req.body.token.trim().length >= 16
      ? req.body.token.trim()
      : generateShareToken();
  const kind =
    req.body?.kind === 'doctor_brief' || req.body?.kind === 'nest_snapshot'
      ? req.body.kind
      : 'er_qr';
  const record: PublicShareRecord & { id: string } = {
    id: token,
    token,
    householdId,
    memberId: req.body?.memberId ? String(req.body.memberId) : undefined,
    kind,
    title: String(req.body?.title || 'Shared Card'),
    redactedPayload:
      req.body?.redactedPayload && typeof req.body.redactedPayload === 'object'
        ? req.body.redactedPayload
        : {},
    includeInsurance: Boolean(req.body?.includeInsurance ?? false),
    active: true,
    createdAt: new Date().toISOString(),
  };
  await publicShareDb.put(PUBLIC_SHARES_COL, record);
  okResponse(res, SERVICE_NAME, record, 201);
});

app.delete('/v1/shares/:token', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const token = String(req.params.token);
  const existing = await publicShareDb.getById(PUBLIC_SHARES_COL, token);
  if (!existing || existing.householdId !== householdId) {
    res.status(404).json({ ok: false, service: SERVICE_NAME, error: 'Share link not found' });
    return;
  }
  await publicShareDb.put(PUBLIC_SHARES_COL, {
    ...existing,
    id: token,
    active: false,
    revokedAt: new Date().toISOString(),
  } as PublicShareRecord & { id: string });
  okResponse(res, SERVICE_NAME, { revoked: true, token });
});

app.get('/v1/public/shares/:token', async (req, res: Response) => {
  const token = String(req.params.token);
  const existing = await publicShareDb.getById(PUBLIC_SHARES_COL, token);
  if (!existing || !existing.active) {
    res.status(404).json({ ok: false, service: SERVICE_NAME, error: 'Share link expired or revoked' });
    return;
  }
  okResponse(res, SERVICE_NAME, {
    kind: existing.kind,
    title: existing.title,
    payload: existing.redactedPayload,
    createdAt: existing.createdAt,
  });
});

startService(app, { serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });
