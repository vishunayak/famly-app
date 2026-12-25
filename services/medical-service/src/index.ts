import { Response } from 'express';
import {
  AuthedRequest,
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
} from '@famly/shared';

const SERVICE_NAME = 'famly-medical-service';
const PORT = Number(process.env.PORT || 8082);
const PROJECT_ID = process.env.GCP_PROJECT_ID || 'famly-app-2026';

// In-memory store (replace with Firestore `households/{householdId}/records` in prod)
const recordsByHousehold = new Map<string, MedicalRecord[]>();

function getRecords(householdId: string): MedicalRecord[] {
  if (!recordsByHousehold.has(householdId)) {
    recordsByHousehold.set(householdId, []);
  }
  return recordsByHousehold.get(householdId)!;
}

function extractMedsHeuristic(text: string): ExtractedMedicine[] {
  const lower = text.toLowerCase();
  const meds: ExtractedMedicine[] = [];

  if (lower.includes('telma') || lower.includes('telmisartan')) {
    meds.push({ name: 'Telmisartan 40mg', dosage: '40mg', timing: 'Morning after breakfast', condition: 'Hypertension', store: 'tata_1mg', change: 'kept' });
  }
  if (lower.includes('metformin') || lower.includes('glycomet')) {
    meds.push({ name: 'Metformin 500mg', dosage: '500mg', timing: 'After dinner', condition: 'Diabetes', store: 'amazon_pharmacy', change: 'kept' });
  }
  if (lower.includes('dolo') || lower.includes('paracetamol')) {
    meds.push({ name: 'Paracetamol 650mg', dosage: '650mg', timing: 'SOS for fever', condition: 'General / Viral', store: 'tata_1mg', change: 'new' });
  }

  return meds;
}

const app = createServiceApp({ serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });

app.get('/v1/records', requireHouseholdAuth, (req: AuthedRequest, res: Response) => {
  const records = getRecords(req.householdId!);
  const memberId = typeof req.query.memberId === 'string' ? req.query.memberId : undefined;
  const filtered = memberId ? records.filter((r) => r.memberId === memberId) : records;
  okResponse(res, SERVICE_NAME, { householdId: req.householdId, records: filtered });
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

app.post('/v1/records/parse', requireHouseholdAuth, (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const body = (req.body || {}) as Partial<RecordParseRequest>;
  const existing = getRecords(householdId);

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
  }

  existing.unshift(record);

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

app.get('/v1/records/emergency/:memberId', requireHouseholdAuth, (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const memberId = String(req.params.memberId);
  const activeRecords = getRecords(householdId).filter((r) => r.memberId === memberId && r.status === 'active');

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
