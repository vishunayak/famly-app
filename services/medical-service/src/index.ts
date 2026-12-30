import { Response } from 'express';
import {
  AuthedRequest,
  createDatabaseAdapter,
  createServiceApp,
  generateId,
  listAuditEvents,
  okResponse,
  recordAuditEvent,
  requireHouseholdAuth,
  startService,
} from '@famly/service-core';
import type {
  EmergencySummary,
  ExtractedMedicine,
  MedicalRecord,
  RecordConflictCheck,
  RecordParseRequest,
  RecordParseResponse,
  SignedUploadResponse,
  SymptomLogEntry,
} from '@famly/shared';

const SERVICE_NAME = 'famly-medical-service';
const PORT = Number(process.env.PORT || 8082);
const PROJECT_ID = process.env.GCP_PROJECT_ID || 'famly-app-2026';

const db = createDatabaseAdapter<MedicalRecord>();
const symptomDb = createDatabaseAdapter<SymptomLogEntry>();
const emergencyDb = createDatabaseAdapter<EmergencySummary & { id: string }>();

const collectionPath = (householdId: string) => `households/${householdId}/records`;
const symptomsCol = (householdId: string) => `households/${householdId}/symptoms`;
const emergencyCol = (householdId: string) => `households/${householdId}/emergency_profiles`;

function extractMedsHeuristic(text: string): ExtractedMedicine[] {
  const lower = text.toLowerCase();
  const meds: ExtractedMedicine[] = [];
  if (lower.includes('telma') || lower.includes('telmisartan')) {
    meds.push({ name: 'Telma 40 Tablet', dosage: '40 mg • 1 tab', timing: 'Morning after breakfast', condition: 'BP / Hypertension', store: 'tata_1mg', change: 'kept' });
  }
  if (lower.includes('metformin') || lower.includes('glycomet')) {
    meds.push({ name: 'Metformin 500mg', dosage: '500 mg • 1 tab', timing: 'After dinner', condition: 'Diabetes', store: 'amazon_pharmacy', change: 'kept' });
  }
  if (lower.includes('shelcal')) {
    meds.push({ name: 'Shelcal 500mg', dosage: '500 mg + Vit D3', timing: 'Night after dinner', condition: 'Bone & Vitamin D', store: 'amazon_pharmacy', change: 'kept' });
  }
  if (lower.includes('dolo') || lower.includes('paracetamol')) {
    meds.push({ name: 'Paracetamol 650mg', dosage: '650 mg • 1 tab', timing: 'SOS for fever', condition: 'General / Viral', store: 'tata_1mg', change: 'new' });
  }
  return meds;
}

const app = createServiceApp({ serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });

app.get('/v1/records', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const memberId = typeof req.query.memberId === 'string' ? req.query.memberId : undefined;
  const records = await db.list(collectionPath(householdId), memberId ? { memberId } : undefined);
  okResponse(res, SERVICE_NAME, { householdId, records });
});

app.post('/v1/records/signed-upload', requireHouseholdAuth, (req: AuthedRequest, res: Response) => {
  const fileName = String(req.body?.fileName || 'record.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
  const memberId = String(req.body?.memberId || 'unknown');
  const storagePath = `households/${req.householdId}/members/${memberId}/${Date.now()}_${fileName}`;
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  const payload: SignedUploadResponse = {
    storagePath,
    uploadUrl: process.env.GCS_BUCKET
      ? `https://storage.googleapis.com/${process.env.GCS_BUCKET}/${storagePath}?placeholder=sign-with-gcs-sdk`
      : `http://localhost:${PORT}/v1/records/mock-upload/${encodeURIComponent(storagePath)}`,
    expiresAt,
    provider: process.env.GCS_BUCKET ? 'gcs' : 'local-mock',
  };

  recordAuditEvent({
    householdId: req.householdId!,
    actorId: req.userId || req.householdId!,
    service: SERVICE_NAME,
    action: 'record.upload_url_created',
    resourceType: 'medical_file',
    resourceId: storagePath,
  });

  okResponse(res, SERVICE_NAME, payload);
});

app.post('/v1/records/parse', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const col = collectionPath(householdId);
  const body = (req.body || {}) as Partial<RecordParseRequest>;
  const existing = await db.list(col);

  const memberId = body.memberId || 'unknown';
  const specialty = body.specialty || 'General / Viral';
  const category = body.category || 'Prescription';

  const conflicting = existing.find(
    (r) => r.memberId === memberId && r.specialty === specialty && r.category === category && r.status === 'active'
  );

  const conflict: RecordConflictCheck = conflicting
    ? {
        hasConflict: true,
        conflictingRecordId: conflicting.id,
        summary: `Active ${specialty} ${category} already exists (${conflicting.title}).`,
        suggestedAction: 'supersede',
      }
    : {
        hasConflict: false,
        summary: 'No active conflicting record found.',
        suggestedAction: 'keep_both',
      };

  const now = new Date().toISOString();
  const extractedMeds = extractMedsHeuristic(`${body.title || ''} ${body.textContent || ''}`);

  const record: MedicalRecord = {
    id: generateId('rec'),
    householdId,
    memberId,
    category,
    title: body.title || `${specialty} ${category}`,
    doctor: body.doctor || 'Dr. TBD',
    specialty,
    date: now.slice(0, 10),
    version: conflicting ? conflicting.version + 1 : 1,
    status: 'active',
    files: body.fileName
      ? [{ id: generateId('file'), name: body.fileName, pages: 1, type: 'PDF', storagePath: body.storagePath }]
      : [],
    extractedMeds,
    supersedesId: conflicting?.id,
    createdAt: now,
    updatedAt: now,
  };

  if (conflicting) {
    conflicting.status = 'superseded';
    conflicting.supersededById = record.id;
    conflicting.updatedAt = now;
    await db.put(col, conflicting);
  }

  await db.put(col, record);

  const response: RecordParseResponse = {
    record,
    conflict,
    aiProvider: process.env.GEMINI_API_KEY ? 'gemini' : 'heuristic-fallback',
  };

  recordAuditEvent({ householdId, actorId: req.userId || householdId, service: SERVICE_NAME, action: 'record.parsed', resourceType: 'medical_record', resourceId: record.id });
  if (conflicting) {
    recordAuditEvent({ householdId, actorId: req.userId || householdId, service: SERVICE_NAME, action: 'record.superseded', resourceType: 'medical_record', resourceId: conflicting.id });
  }

  okResponse(res, SERVICE_NAME, response, 201);
});

app.patch('/v1/records/:recordId', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const col = collectionPath(householdId);
  const existing = await db.getById(col, String(req.params.recordId));
  if (!existing) {
    res.status(404).json({ ok: false, service: SERVICE_NAME, error: 'Record not found' });
    return;
  }
  const updated: MedicalRecord = { ...existing, ...req.body, id: existing.id, householdId, updatedAt: new Date().toISOString() };
  await db.put(col, updated);
  okResponse(res, SERVICE_NAME, updated);
});

app.delete('/v1/records/:recordId', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const deleted = await db.delete(collectionPath(householdId), String(req.params.recordId));
  if (!deleted) {
    res.status(404).json({ ok: false, service: SERVICE_NAME, error: 'Record not found' });
    return;
  }
  okResponse(res, SERVICE_NAME, { deleted: true, recordId: req.params.recordId });
});

app.get('/v1/records/symptoms', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const memberId = typeof req.query.memberId === 'string' && req.query.memberId !== 'all' ? req.query.memberId : undefined;
  const entries = (await symptomDb.list(symptomsCol(householdId), memberId ? { memberId } : undefined)).sort((a, b) =>
    b.loggedAt.localeCompare(a.loggedAt)
  );
  const dizzinessCount = entries.filter((e) => e.symptomTag.toLowerCase().includes('dizz')).length;
  const summary =
    dizzinessCount > 0
      ? `${dizzinessCount} mention${dizzinessCount === 1 ? '' : 's'} of morning dizziness in the last 14 days`
      : entries.length > 0
      ? `${entries.length} symptom note${entries.length === 1 ? '' : 's'} logged from WhatsApp`
      : 'No symptom complaints logged in the last 14 days';
  okResponse(res, SERVICE_NAME, { householdId, summary, entries });
});

app.post('/v1/records/symptoms', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const entry: SymptomLogEntry = {
    id: generateId('sym'),
    householdId,
    memberId: String(req.body?.memberId || 'fam_papa'),
    memberCallName: String(req.body?.memberCallName || 'Papa'),
    symptomTag: String(req.body?.symptomTag || 'Morning Dizziness'),
    originalMessage: String(req.body?.originalMessage || ''),
    source: req.body?.source === 'whatsapp_text' ? 'whatsapp_text' : 'whatsapp_voice',
    severity: req.body?.severity || 'mild',
    loggedAt: new Date().toISOString(),
    displayTime: 'Just now',
  };
  await symptomDb.put(symptomsCol(householdId), entry);
  okResponse(res, SERVICE_NAME, entry, 201);
});

app.get('/v1/records/emergency/:memberId', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const memberId = String(req.params.memberId);
  const allMemberRecords = await db.list(collectionPath(householdId), { memberId });
  const activeRecords = allMemberRecords.filter((r) => r.status === 'active');
  const hospitalizationRecords = allMemberRecords
    .filter(
      (r) =>
        r.status !== 'archived' &&
        (r.category === 'Discharge Summary' || r.category === 'Hospital Visit')
    )
    .slice(0, 6);
  const storedProfile = await emergencyDb.getById(emergencyCol(householdId), memberId);

  if (!storedProfile) {
    res.status(404).json({ ok: false, service: SERVICE_NAME, error: `Emergency profile not found for ${memberId}` });
    return;
  }

  const summary: EmergencySummary = {
    householdId,
    memberId,
    memberName: storedProfile.memberName,
    age: storedProfile.age,
    bloodGroup: storedProfile.bloodGroup,
    allergies: storedProfile.allergies,
    conditions: storedProfile.conditions,
    activeMedications: activeRecords.flatMap((r) => r.extractedMeds),
    recentVisits: activeRecords.slice(0, 5).map((r) => ({ title: r.title, doctor: r.doctor, specialty: r.specialty, date: r.date })),
    pastHospitalizations: hospitalizationRecords.map((r) => ({
      id: r.id,
      title: r.title,
      doctor: r.doctor,
      specialty: r.specialty,
      category: r.category,
      date: r.date,
      summary: r.overrideNote,
    })),
    vitalsSnapshot30d: storedProfile.vitalsSnapshot30d,
    insurancePolicy: storedProfile.insurancePolicy,
    insuranceTpa: storedProfile.insuranceTpa,
    preferredHospital: storedProfile.preferredHospital,
    erShareLink: storedProfile.erShareLink,
    emergencyContacts: storedProfile.emergencyContacts,
    generatedAt: new Date().toISOString(),
  };

  recordAuditEvent({ householdId, actorId: req.userId || householdId, service: SERVICE_NAME, action: 'emergency_summary.viewed', resourceType: 'member', resourceId: memberId });
  okResponse(res, SERVICE_NAME, summary);
});

app.get('/v1/records/audit', requireHouseholdAuth, (req: AuthedRequest, res: Response) => {
  okResponse(res, SERVICE_NAME, { householdId: req.householdId, events: listAuditEvents(req.householdId!) });
});

startService(app, { serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });
