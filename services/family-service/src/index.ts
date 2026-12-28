import { Response } from 'express';
import {
  AuthedRequest,
  createDatabaseAdapter,
  createServiceApp,
  generateId,
  okResponse,
  requireHouseholdAuth,
  startService,
} from '@famly/service-core';
import type { CareRule, FamilyMember } from '@famly/shared';

const SERVICE_NAME = 'famly-family-service';
const PORT = Number(process.env.PORT || 8081);
const PROJECT_ID = process.env.GCP_PROJECT_ID || 'famly-app-2026';

const memberDb = createDatabaseAdapter<FamilyMember>();
const ruleDb = createDatabaseAdapter<CareRule>();

const membersCol = (householdId: string) => `households/${householdId}/members`;
const rulesCol = (householdId: string) => `households/${householdId}/rules`;

const app = createServiceApp({ serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });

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

startService(app, { serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });
