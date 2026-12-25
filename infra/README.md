# GCP Infrastructure Notes (`famly-app-2026`)

Keep usage within the GCP free tier while building:

1. **Cloud Run (`services/api`)**:
   - Deploy in `asia-south1` (Mumbai) with `--min-instances=0` and `--max-instances=1` while prototyping.
   - Connect GitHub repo `vishunayak/famly-app` (root path: `services/api`) for auto-deploys on `main`.
2. **Firestore (Native mode)**:
   - Place in `asia-south1`.
   - Apply `infra/firestore.rules` before accepting real user data.
3. **Cloud Storage**:
   - Create one private bucket for medical records (PDFs/photos). Never enable public access; serve files using short-lived signed URLs from `services/api`.
4. **Secret Manager**:
   - Store `GEMINI_API_KEY`, `WHATSAPP_ACCESS_TOKEN`, and `WHATSAPP_VERIFY_TOKEN` in Secret Manager and mount them into Cloud Run as environment variables.
