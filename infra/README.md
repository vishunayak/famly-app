# GCP Free-Tier Microservices Architecture (`famly-app-2026`)

> Brand naming is configurable via `APP_NAME`, `APP_SLUG`, and `SERVICE_PREFIX` environment variables so the app can be renamed without code rewrites.

## Architecture Overview

```text
Mobile App (Expo) / WhatsApp Cloud API
                 │
                 ▼
     [1] API Gateway (Cloud Run :8080)
          services/api
       ┌─────────┼──────────┐
       ▼         ▼          ▼
[2] Family    [3] Medical  [4] AI Cart & Voice
   :8081         :8082          :8083
   (Cloud Run)   (Cloud Run)    (Cloud Run)
       │             │              │
       └──────┬──────┴──────┬───────┘
              ▼             ▼
         Firestore     Cloud Storage (private)
       (Native mode)   (signed URLs only)
              │
              ▼
         Secret Manager (GEMINI_API_KEY, WHATSAPP_*)
```

## Free-Tier Guardrails
- **Cloud Run** (4 services): deploy in `asia-south1` with `--min-instances=0 --max-instances=1` (stays inside the 2M requests/month free tier).
- **Firestore**: Native mode, single region `asia-south1` (1 GiB storage, 50K reads / 20K writes per day free). Apply [`infra/firestore.rules`](./firestore.rules) before accepting real user data.
- **Cloud Storage**: 1 private bucket for medical records (PDFs/photos). Never enable public access; serve via short-lived signed URLs from `medical-service`.
- **Secret Manager**: store `GEMINI_API_KEY`, `WHATSAPP_ACCESS_TOKEN`, and `WHATSAPP_VERIFY_TOKEN` (6 active secret versions free/month).
- **Budget Alert**: keep a hard alert at `₹100/month` (`EXCLUDE_ALL_CREDITS`).

## Local Firestore Emulator (₹0 Cost Before GCP Deploy)
Run the exact Firestore engine and [`infra/firestore.rules`](./firestore.rules) locally (uses port **`8089`** so it never clashes with API Gateway `:8080` or Expo `:8081`):

```powershell
# Start Firestore Emulator + Emulator UI (http://localhost:4000)
npx firebase-tools emulators:start --only firestore --project famly-app-2026 --config infra/firebase.json
```

Then set in your backend env:
```text
DB_PROVIDER=firestore
FIRESTORE_EMULATOR_HOST=127.0.0.1:8089
```
Moving to live GCP Firestore (`asia-south1`) later simply removes `FIRESTORE_EMULATOR_HOST`.

## Deployment (Do Not Run Until Ready)
Build and deploy each service from repo root:

```bash
# Example for one service (repeat for api, family-service, medical-service, ai-cart-service)
gcloud run deploy ${SERVICE_PREFIX:-famly}-family-service \
  --project=${GCP_PROJECT_ID:-famly-app-2026} \
  --region=asia-south1 \
  --source=. \
  --min-instances=0 \
  --max-instances=1 \
  --no-allow-unauthenticated
```
