import { Response } from 'express';
import {
  AuthedRequest,
  createServiceApp,
  generateId,
  isSeedDataEnabled,
  okResponse,
  requireHouseholdAuth,
  startService,
} from '@famly/service-core';
import type { CareRule, FamilyMember } from '@famly/shared';

const SERVICE_NAME = 'famly-family-service';
const PORT = Number(process.env.PORT || 8081);
const PROJECT_ID = process.env.GCP_PROJECT_ID || 'famly-app-2026';

// In-memory store (replace with Firestore collection `households/{householdId}/members` in prod)
const membersByHousehold = new Map<string, FamilyMember[]>();
const rulesByHousehold = new Map<string, CareRule[]>();

function getMembers(householdId: string): FamilyMember[] {
  if (!membersByHousehold.has(householdId)) {
    const now = new Date().toISOString();
    const seed: FamilyMember[] = isSeedDataEnabled()
      ? [
          {
            id: 'mem_seed_mom',
            householdId,
            callName: 'Mom',
            fullName: 'Sunita Nayak',
            relationTag: 'Mom',
            phone: '+91 98200 11223',
            age: '62',
            bloodGroup: 'B+',
            pinCode: '560038',
            conditions: 'Hypertension, Type 2 Diabetes',
            allergies: 'Penicillin',
            whatsappLinked: true,
            createdAt: now,
            updatedAt: now,
          },
          {
            id: 'mem_seed_dad',
            householdId,
            callName: 'Dad',
            fullName: 'Rajesh Nayak',
            relationTag: 'Dad',
            phone: '+91 98200 44556',
            age: '66',
            bloodGroup: 'O+',
            pinCode: '560038',
            conditions: 'Hypertension, Mild Osteoarthritis',
            allergies: 'None',
            whatsappLinked: true,
            createdAt: now,
            updatedAt: now,
          },
        ]
      : [];
    membersByHousehold.set(householdId, seed);
  }
  return membersByHousehold.get(householdId)!;
}

function getRules(householdId: string): CareRule[] {
  if (!rulesByHousehold.has(householdId)) {
    rulesByHousehold.set(householdId, [
      {
        id: 'rule_low_sodium',
        householdId,
        label: 'Low Sodium',
        description: 'Prefer low-sodium staples for blood pressure management.',
        active: true,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'rule_diabetic_friendly',
        householdId,
        label: 'Diabetic Friendly',
        description: 'Swap refined sugar items for zero-sugar or low-GI options.',
        active: true,
        createdAt: new Date().toISOString(),
      },
    ]);
  }
  return rulesByHousehold.get(householdId)!;
}

const app = createServiceApp({ serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });

app.get('/v1/family', requireHouseholdAuth, (req: AuthedRequest, res: Response) => {
  const members = getMembers(req.householdId!);
  okResponse(res, SERVICE_NAME, { householdId: req.householdId, members });
});

app.post('/v1/family', requireHouseholdAuth, (req: AuthedRequest, res: Response) => {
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

  getMembers(householdId).push(member);
  okResponse(res, SERVICE_NAME, member, 201);
});

app.patch('/v1/family/:memberId', requireHouseholdAuth, (req: AuthedRequest, res: Response) => {
  const members = getMembers(req.householdId!);
  const idx = members.findIndex((m) => m.id === req.params.memberId);
  if (idx === -1) {
    res.status(404).json({ ok: false, service: SERVICE_NAME, error: 'Member not found' });
    return;
  }
  members[idx] = {
    ...members[idx],
    ...req.body,
    id: members[idx].id,
    householdId: req.householdId,
    updatedAt: new Date().toISOString(),
  };
  okResponse(res, SERVICE_NAME, members[idx]);
});

app.delete('/v1/family/:memberId', requireHouseholdAuth, (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const members = getMembers(householdId);
  const next = members.filter((m) => m.id !== req.params.memberId);
  if (next.length === members.length) {
    res.status(404).json({ ok: false, service: SERVICE_NAME, error: 'Member not found' });
    return;
  }
  membersByHousehold.set(householdId, next);
  okResponse(res, SERVICE_NAME, { deleted: true, memberId: req.params.memberId });
});

app.get('/v1/rules', requireHouseholdAuth, (req: AuthedRequest, res: Response) => {
  okResponse(res, SERVICE_NAME, { householdId: req.householdId, rules: getRules(req.householdId!) });
});

app.post('/v1/rules', requireHouseholdAuth, (req: AuthedRequest, res: Response) => {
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
  getRules(householdId).push(rule);
  okResponse(res, SERVICE_NAME, rule, 201);
});

startService(app, { serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });
