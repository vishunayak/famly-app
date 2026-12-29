# FamlyNest (`famly-app`)

Production monorepo for **FamlyNest** — one calm app for the family coordinator. Loved ones never install an app; they simply send WhatsApp voice notes.

> The interactive mock/demo prototype lives separately in `vishunayak/famly` (recommended rename: `famly-prototype`).

## Repository Structure

```text
famly-app/
├── apps/mobile/       # React Native (Expo SDK 58 + TypeScript) mobile app
├── services/api/      # Node.js + TypeScript API for GCP Cloud Run
├── packages/shared/   # Shared TypeScript domain types
├── infra/             # Firestore security rules & GCP setup notes
├── .env.example       # Local environment template (never commit real .env!)
└── .gitignore         # Blocks node_modules/, .env*, keys, build artifacts
```

## Quick Start (Local)

```bash
npm install
npm run shared:build
npm run api:dev        # Starts Cloud Run starter API on http://localhost:8080
npm run mobile:web     # Starts Expo app on web
```

## GCP Setup (`famly-app-2026`)

- **Project ID**: `famly-app-2026` (budget alert: ₹100/month, `EXCLUDE_ALL_CREDITS`)
- **Recommended free-tier stack**:
  - **API**: Cloud Run (`asia-south1`, scales to `0` when idle)
  - **Database**: Firestore (Native mode)
  - **Medical Record Files**: Cloud Storage (private bucket, signed URLs)
  - **AI Parsing**: Gemini API (voice notes → cart, medical records → extracted meds)
  - **Secrets**: Secret Manager

See [`infra/README.md`](./infra/README.md) for deployment steps.
