import express, { Request, Response } from 'express';
import cors from 'cors';

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

const PORT = Number(process.env.PORT || 8080);

app.get('/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    service: 'famly-api',
    project: process.env.GCP_PROJECT_ID || 'famly-app-2026',
    timestamp: new Date().toISOString(),
  });
});

// Placeholder: wire up Firestore household members collection
app.get('/v1/family', (_req: Request, res: Response) => {
  res.json({
    members: [],
    note: 'Connect Firestore (asia-south1) to persist family circle members.',
  });
});

// Placeholder: wire up Cloud Storage signed URL upload + Gemini OCR extraction
app.post('/v1/records/parse', (req: Request, res: Response) => {
  res.status(501).json({
    ok: false,
    message: 'Medical record OCR & version conflict check — wire Gemini API via Secret Manager.',
    received: {
      memberId: req.body?.memberId ?? null,
      category: req.body?.category ?? 'Prescription',
    },
  });
});

// Placeholder: wire up WhatsApp voice-note webhook + Gemini recommendation engine
app.post('/v1/voice-notes/parse', (req: Request, res: Response) => {
  res.status(501).json({
    ok: false,
    message: 'Voice-note → smart cart recommendation engine — wire Gemini API via Secret Manager.',
    received: {
      transcript: req.body?.transcript ?? '',
      activeRules: req.body?.activeRules ?? [],
    },
  });
});

app.listen(PORT, () => {
  console.log(`famly-api listening on :${PORT}`);
});
