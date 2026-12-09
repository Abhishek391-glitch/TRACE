# TRACE — Every Clue Matters

> **Lost. Traced. Found.**

TRACE is an autonomous AI-powered Lost & Found investigative platform built for the PromptWars × NIAT hackathon using the Google Cloud & Firebase ecosystem:

- **Google Gemini (`google-genai`)**: `gemini-3.8-flash` (with `gemini-3.5-flash-lite` fallback) for multimodal item analysis, Digital Item DNA extraction, and evidence verification, plus `gemini-embedding-001` & `gemini-embedding-2` for cross-modal semantic & visual embeddings.
- **Firebase Authentication**: Client Email/Password + Google Sign-In (`firebase` Web SDK) verified server-side via `firebase-admin` ID tokens.
- **Cloud Firestore**: Production persistence across 18 collections with `@firestore.transactional` single-use recovery code consumption (`PERSISTENCE_BACKEND=firestore`).
- **Cloud Storage for Firebase**: Private item photography and ownership verification attachments stored as `gs://` objects behind signed/RBAC `/api/files/{image_id}` endpoints (`STORAGE_BACKEND=firebase`).
- **Google Cloud Run + Google Secret Manager**: Single-container production deployment (`Dockerfile`) with IAM workload identity / Secret Manager credential loading.

---

## Repository Structure

```text
TRACE/
├── ui/                         # Read-only Google Stitch reference exports
├── frontend/                   # React + Vite + TypeScript + Firebase Web SDK + React Flow + Leaflet PWA
├── backend/                    # FastAPI server, Firebase/Firestore/Secret Manager services, AI & Deduction Engine
│   ├── app/store/              # TraceStore abstraction (FirestoreTraceStore & explicit dev SqliteTraceStore)
│   └── scripts/                # migrate_sqlite_to_firestore.py data migration utility
├── tests/                      # Automated pytest E2E suite & reranking evaluation benchmark
├── docs/ARCHITECTURE.md        # Technical architecture & signature innovations
├── firebase.json               # Firebase project configuration (Firestore rules, indexes, Storage rules)
├── firestore.rules             # Cloud Firestore RBAC + double-blind privacy security rules
├── firestore.indexes.json      # Composite indexes for reports, claims, notifications & events
├── storage.rules               # Default-deny Firebase Storage rules (private server-mediated access)
├── Dockerfile                  # Cloud Run multi-stage container build (SPA + FastAPI)
└── .env.example                # Google Services & local development environment template
```

---

## Google Services & Firebase Setup

### 1. Create Firebase + Google Cloud Project
1. Create a project in [Firebase Console](https://console.firebase.google.com/) (enable Google Cloud / Blaze billing for Cloud Run & Secret Manager).
2. Enable Google Cloud APIs (`firestore.googleapis.com`, `firebasestorage.googleapis.com`, `identitytoolkit.googleapis.com`, `run.googleapis.com`, `secretmanager.googleapis.com`, `cloudbuild.googleapis.com`).
3. Enable **Firebase Authentication** → Sign-in methods: **Email/Password** and **Google** (add your Cloud Run URL to Authorized Domains).
4. Create a **Cloud Firestore** database (Native mode) and **Cloud Storage for Firebase** bucket.
5. Deploy rules and indexes using Firebase CLI:
   ```powershell
   npx firebase-tools login
   npx firebase-tools use <YOUR_FIREBASE_PROJECT_ID>
   npx firebase-tools deploy --only firestore:rules,firestore:indexes,storage
   ```

### 2. Local Windows Startup
1. Copy `.env.example` to `.env`:
   ```powershell
   Copy-Item .env.example .env
   ```
   - Set `GEMINI_API_KEY` for live Gemini multimodal & embedding intelligence.
   - To run locally against Cloud Firestore + Firebase Auth, set `PERSISTENCE_BACKEND=firestore`, `STORAGE_BACKEND=firebase`, `FIREBASE_PROJECT_ID`, `FIREBASE_STORAGE_BUCKET`, `GOOGLE_APPLICATION_CREDENTIALS`, and `VITE_FIREBASE_*`.
   - For zero-cloud offline local dev only, explicitly set `TRACE_ENV=development`, `PERSISTENCE_BACKEND=sqlite`, and `STORAGE_BACKEND=local` (note: production refuses SQLite/local disk fallback).

2. Start Backend:
   ```powershell
   cd backend
   python -m venv .venv
   .\.venv\Scripts\python.exe -m pip install -r requirements.txt
   .\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
   ```

3. Start Frontend:
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```
   Open `http://localhost:5173`.

### 3. Migrate Existing Local SQLite Data to Cloud Firestore
```powershell
.\backend\.venv\Scripts\python.exe backend\scripts\migrate_sqlite_to_firestore.py --sqlite-path backend\data\trace.db --upload-files
```

---

## Automated Tests & Measured Evaluation

```powershell
.\backend\.venv\Scripts\python.exe -m pytest tests/test_trace_e2e.py -v
.\backend\.venv\Scripts\python.exe tests/evaluate_reranking.py
```

- `tests/test_trace_e2e.py`: Covers Lost/Found reporting, Information-Gain clue reranking, Reverse Investigation auto-resumption, prompt-injection escalation, double-blind claim isolation, Cloud Firestore `FirestoreTraceStore` transactional handover, Firebase ID token verification, private Firebase Storage `gs://` access control, and `TRACE_ENV=production` fail-fast persistence guards.
- `tests/evaluate_reranking.py`: Synthetic 4-case ambiguity benchmark (`0/4` baseline vs `4/4` Information-Gain clue reranking).

---

## Google Cloud Run Deployment

1. Store sensitive runtime secrets in Google Secret Manager (`TRACE_GEMINI_API_KEY`, `TRACE_AUTH_SECRET`):
   ```bash
   gcloud secrets create TRACE_GEMINI_API_KEY --data-file=-
   gcloud secrets create TRACE_AUTH_SECRET --data-file=-
   ```
2. Build and deploy the container using `Dockerfile` (passing public `VITE_FIREBASE_*` build args for the SPA):
   ```bash
   docker build \
     --build-arg VITE_FIREBASE_API_KEY=<WEB_API_KEY> \
     --build-arg VITE_FIREBASE_AUTH_DOMAIN=<PROJECT_ID>.firebaseapp.com \
     --build-arg VITE_FIREBASE_PROJECT_ID=<PROJECT_ID> \
     --build-arg VITE_FIREBASE_STORAGE_BUCKET=<PROJECT_ID>.firebasestorage.app \
     --build-arg VITE_FIREBASE_MESSAGING_SENDER_ID=<SENDER_ID> \
     --build-arg VITE_FIREBASE_APP_ID=<APP_ID> \
     -t gcr.io/<PROJECT_ID>/trace .
   docker push gcr.io/<PROJECT_ID>/trace

   gcloud run deploy trace \
     --image gcr.io/<PROJECT_ID>/trace \
     --region us-central1 \
     --allow-unauthenticated \
    --set-env-vars "TRACE_ENV=production,PERSISTENCE_BACKEND=firestore,STORAGE_BACKEND=firebase,GCP_PROJECT_ID=<PROJECT_ID>,FIREBASE_PROJECT_ID=<PROJECT_ID>,FIREBASE_STORAGE_BUCKET=<PROJECT_ID>.firebasestorage.app,USE_SECRET_MANAGER=true" \
     --set-secrets "GEMINI_API_KEY=TRACE_GEMINI_API_KEY:latest,TRACE_AUTH_SECRET=TRACE_AUTH_SECRET:latest"
   ```

---

## Vercel Deployment (Serverless FastAPI + Vite SPA)

TRACE includes [vercel.json](vercel.json), [api/index.py](api/index.py), root [requirements.txt](requirements.txt), and [.vercelignore](.vercelignore).

Because Vercel executes functions on a read-only filesystem without a GCP metadata server, configure these Environment Variables in **Vercel → Project → Settings → Environment Variables** (Production & Preview):

- **Required Server Variables**:
  - `TRACE_ENV=production`
  - `PERSISTENCE_BACKEND=firestore`
  - `STORAGE_BACKEND=firebase`
  - `FIREBASE_PROJECT_ID=<your-firebase-project-id>`
  - `FIREBASE_STORAGE_BUCKET=<your-project-id>.firebasestorage.app`
  - `FIREBASE_SERVICE_ACCOUNT_JSON=<full service account JSON>` *(or `FIREBASE_SERVICE_ACCOUNT_BASE64=<base64 encoded JSON>`)*
  - `TRACE_AUTH_SECRET=<32+ character random secret>`
  - `GEMINI_API_KEY=<your Gemini API key>`
- **Required Public Frontend Variables** (`VITE_*`, bundled into `frontend/dist`):
  - `VITE_API_BASE_URL=/api`
  - `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`
