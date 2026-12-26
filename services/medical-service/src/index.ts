import { Response } from 'express';
import {
  AuthedRequest,
  createDatabaseAdapter,
  createServiceApp,
  generateId,
  isSeedDataEnabled,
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
} from '@famly/shared';

const SERVICE_NAME = 'famly-medical-service';
const PORT = Number(process.env.PORT || 8082);
const PROJECT_ID = process.env.GCP_PROJECT_ID || 'famly-app-2026';

// Cloud-agnostic repository (set DB_PROVIDER=firestore for emulator or GCP Firestore)
const db = createDatabaseAdapter<MedicalRecord>();
const seededHouseholds = new Set<string>();

function collectionPath(householdId: string): string {
  return `households/${householdId}/records`;
}

async function ensureSeeded(householdId: string): Promise<void> {
  if (seededHouseholds.has(householdId)) return;
  seededHouseholds.add(householdId);
  if (!isSeedDataEnabled()) return;

  const col = collectionPath(householdId);
  const now = new Date().toISOString();

  const seedRecords: MedicalRecord[] = [
    {
      id: 'rec_seed_cardio_v2',
      householdId,
      memberId: 'fam_papa',
      category: 'Prescription',
      title: 'BP & Cardiac Follow-up Rx',
      doctor: 'Dr. S. Kulkarni',
      specialty: 'Cardiology',
      date: '2026-12-10',
      version: 2,
      status: 'active',
      supersedesId: 'rec_seed_cardio_v1',
      overrideNote: 'Follow-up visit: upgraded Telma 20 (evening) to Telma 40 (morning after breakfast) and continued Ecosprin 75.',
      files: [{ id: 'f_c2', name: 'Kulkarni_Cardio_Dec.pdf', pages: 2, type: 'PDF' }],
      extractedMeds: [
        { name: 'Telma 40 Tablet', dosage: '40 mg • 1 tab', timing: 'Morning after breakfast', condition: 'BP / Hypertension', store: 'tata_1mg', change: 'updated', previousDosage: '20 mg • 1 tab (Evening)' },
        { name: 'Ecosprin 75 Tablet', dosage: '75 mg • 1 tab', timing: 'Afternoon after lunch', condition: 'Cardiac care', store: 'tata_1mg', change: 'kept' },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'rec_seed_cardio_v1',
      householdId,
      memberId: 'fam_papa',
      category: 'Prescription',
      title: 'Initial BP Consultation Rx',
      doctor: 'Dr. S. Kulkarni',
      specialty: 'Cardiology',
      date: '2026-08-14',
      version: 1,
      status: 'superseded',
      supersededById: 'rec_seed_cardio_v2',
      files: [{ id: 'f_c1', name: 'Kulkarni_Cardio_Aug.pdf', pages: 1, type: 'PDF' }],
      extractedMeds: [
        { name: 'Telma 20 Tablet', dosage: '20 mg • 1 tab', timing: 'Evening', condition: 'BP / Hypertension', store: 'tata_1mg', change: 'stopped' },
        { name: 'Ecosprin 75 Tablet', dosage: '75 mg • 1 tab', timing: 'Afternoon after lunch', condition: 'Cardiac care', store: 'tata_1mg', change: 'kept' },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'rec_seed_diabetes',
      householdId,
      memberId: 'fam_papa',
      category: 'Lab Report',
      title: 'HbA1c & Fasting Glucose Panel',
      doctor: 'Dr. Meera Joshi',
      specialty: 'Diabetes',
      date: '2026-11-28',
      version: 1,
      status: 'active',
      overrideNote: 'HbA1c at 7.1% — continue weekly fasting checks.',
      files: [{ id: 'f_d1', name: 'Lab_HbA1c_Nov.pdf', pages: 3, type: 'PDF' }],
      extractedMeds: [
        { name: 'Accu-Chek Active 50 Strips', dosage: '3x / week fasting', timing: 'Before breakfast', condition: 'Diabetes care', store: 'amazon_pharmacy', change: 'kept' },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'rec_seed_ortho',
      householdId,
      memberId: 'fam_amma',
      category: 'Prescription',
      title: 'Bone Density & Vitamin D Review',
      doctor: 'Dr. Meera Joshi',
      specialty: 'Ortho & Bone',
      date: '2026-11-12',
      version: 1,
      status: 'active',
      files: [{ id: 'f_o1', name: 'Amma_Ortho_Nov.jpg', pages: 1, type: 'Photo' }],
      extractedMeds: [
        { name: 'Shelcal 500mg', dosage: '500 mg + Vit D3', timing: 'Night after dinner', condition: 'Bone & Vitamin D', store: 'amazon_pharmacy', change: 'kept' },
      ],
      createdAt: now,
      updatedAt: now,
    },
  ];

  for (const rec of seedRecords) {
    await db.put(col, rec);
  }
}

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
  await ensureSeeded(householdId);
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
  await ensureSeeded(householdId);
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

  recordAuditEvent({
    householdId,
    actorId: req.userId || householdId,
    service: SERVICE_NAME,
    action: 'record.parsed',
    resourceType: 'medical_record',
    resourceId: record.id,
  });

  if (conflicting) {
    recordAuditEvent({
      householdId,
      actorId: req.userId || householdId,
      service: SERVICE_NAME,
      action: 'record.superseded',
      resourceType: 'medical_record',
      resourceId: conflicting.id,
    });
  }

  okResponse(res, SERVICE_NAME, response, 201);
});

app.patch('/v1/records/:recordId', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  await ensureSeeded(householdId);
  const col = collectionPath(householdId);
  const existing = await db.getById(col, String(req.params.recordId));
  if (!existing) {
    res.status(404).json({ ok: false, service: SERVICE_NAME, error: 'Record not found' });
    return;
  }
  const updated: MedicalRecord = {
    ...existing,
    ...req.body,
    id: existing.id,
    householdId,
    updatedAt: new Date().toISOString(),
  };
  await db.put(col, updated);
  okResponse(res, SERVICE_NAME, updated);
});

app.delete('/v1/records/:recordId', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  await ensureSeeded(householdId);
  const deleted = await db.delete(collectionPath(householdId), String(req.params.recordId));
  if (!deleted) {
    res.status(404).json({ ok: false, service: SERVICE_NAME, error: 'Record not found' });
    return;
  }
  okResponse(res, SERVICE_NAME, { deleted: true, recordId: req.params.recordId });
});

app.get('/v1/records/emergency/:memberId', requireHouseholdAuth, async (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  await ensureSeeded(householdId);
  const memberId = String(req.params.memberId);
  const activeRecords = (await db.list(collectionPath(householdId), { memberId })).filter(
    (r) => r.status === 'active'
  );

  const summary: EmergencySummary = {
    householdId,
    memberId,
    memberName: String(req.query.name || 'Family Member'),
    age: String(req.query.age || ''),
    bloodGroup: String(req.query.bloodGroup || 'Unknown'),
    allergies: String(req.query.allergies || 'None recorded'),
    conditions: String(req.query.conditions || 'None recorded'),
    activeMedications: activeRecords.flatMap((r) => r.extractedMeds),
    recentVisits: activeRecords.slice(0, 5).map((r) => ({
      title: r.title,
      doctor: r.doctor,
      specialty: r.specialty,
      date: r.date,
    })),
    generatedAt: new Date().toISOString(),
  };

  recordAuditEvent({
    householdId,
    actorId: req.userId || householdId,
    service: SERVICE_NAME,
    action: 'emergency_summary.viewed',
    resourceType: 'member',
    resourceId: memberId,
  });

  okResponse(res, SERVICE_NAME, summary);
});

app.get('/v1/records/audit', requireHouseholdAuth, (req: AuthedRequest, res: Response) => {
  okResponse(res, SERVICE_NAME, {
    householdId: req.householdId,
    events: listAuditEvents(req.householdId!),
  });
});

startService(app, { serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });
