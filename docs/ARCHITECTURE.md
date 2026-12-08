# TRACE — System Architecture (`docs/ARCHITECTURE.md`)

## 1. High-Level Architecture

```
React + Vite + TypeScript PWA (Obsidian Intelligence UI)
  ├── Leaflet + OpenStreetMap (Campus location selection & safe handover map)
  ├── React Flow (@xyflow/react) (Interactive Evidence Graph)
  └── Service Worker (caches static shell only; NEVER caches /api/ or private data)
          │
          ▼ HTTP / JSON + Multipart FormData (/api/*)
FastAPI Backend (Python 3.14 local / 3.12 Cloud Run)
  ├── Security & Auth Layer (Firebase Admin ID token verification, CSPRNG recovery codes, prompt-injection sanitization, local demo JWT)
  ├── Google Secret Manager (Optional secret resolution for TRACE_GEMINI_API_KEY, TRACE_AUTH_SECRET, TRACE_FIREBASE_SA_JSON)
  ├── Multimodal AI Service (google-genai: gemini-3.8-flash + gemini-3.5-flash-lite fallback, gemini-embedding-001, gemini-embedding-2)
  ├── Matching Engine (30% visual / 25% semantic / 25% Item DNA / 12% Haversine location / 8% timestamp)
  ├── Information-Gain Deduction Engine (NumPy Shannon entropy H(C) & IG(Q) with H_0 no-match hypothesis)
  ├── Persisted Orchestrator State Machine (bounded jobs, idempotency keys, permitted action transitions)
  └── Persistence & Storage Abstraction (`TraceStore`: Cloud Firestore + Firebase Storage in production; explicit SQLite + local disk opt-in for offline dev)
```

---

## 2. Signature Innovations

### 2.1 Digital Item DNA ("Unique Item Details")
Each report maintains 14 structured physical attributes (`category`, `brand`, `model`, `colour`, `shape`, `material`, `surface_condition`, `scratches`, `dents`, `stickers`, `repairs`, `personal_modifications`, `attached_accessories`, `distinctive_markings`). Every attribute stores:
- `value` (`unknown` when unobserved — never hallucinated)
- `evidence_source` (`gemini_multimodal`, `gemini_text`, `local_extractor`, `user_confirmed`, `clue_response`)
- `reliability` (`0.0` – `1.0`)
- `confirmed_by_user` (`boolean`)
- `visibility` (`public` vs `private`)

### 2.2 Multi-Agent Investigation Orchestrator
- **Identity Agent**: Extracts structured Digital Item DNA and text/multimodal embeddings.
- **Detective Agent**: Retrieves opposite-type reports within isolation boundaries and scores all available modalities.
- **Skeptic Agent**: Challenges leading hypotheses by identifying confirmed attribute conflicts (e.g., matte vs. glossy, carabiner present vs. absent) and chronological mismatches.
- **Clue Discovery Agent**: Invokes the Information-Gain Deduction Engine to pick the single most discriminating public question.
- **Verification Agent**: Performs double-blind private evidence evaluation with prompt-injection checks and attempt limits.
- **Recovery Agent**: Coordinates finder release approval, generates CSPRNG recovery codes, and enforces atomic single-use handover completion.

### 2.3 Information-Gain Deduction Engine (`backend/app/services/deduction_engine.py`)
When competing candidates have close heuristic scores:
1. Converts candidate scores plus an explicit unknown/no-match hypothesis $H_0$ into a normalized heuristic distribution $p$.
2. Computes current uncertainty $H(C) = -\sum p_i \log_2(p_i)$.
3. Evaluates each eligible public attribute question $Q$ (strictly excluding `visibility='private'` attributes) across answer outcomes including `"I don't remember"`.
4. Computes expected information gain $IG(Q) = H(C) - \sum_a P(a) H(C \mid a)$ weighted by reliability, answerability, and user effort.
5. Extracts structured evidence from the user's open-ended clue answer and triggers full candidate re-ranking and Skeptic re-evaluation.

### 2.4 Double-Blind Ownership Verification & Secure Recovery
- Claimant and finder secrets are stored separately in `private_evidence` and never returned in public APIs, investigation graphs, clue questions, or notifications.
- Finder or authorized campus staff approval is mandatory before issuing a recovery code.
- Recovery codes are generated with Python `secrets`, stored as salted SHA-256 hashes (`code_hash`) and symmetric ciphertext (`encrypted_code` readable only by the authorized claimant/staff), expire after `RECOVERY_CODE_TTL_HOURS`, enforce `MAX_RECOVERY_ATTEMPTS`, and are consumed atomically via `UPDATE handovers SET status = 'collected' ... WHERE status = 'ready_for_pickup'`.

### 2.5 Reverse Investigation
Cases with no reliable match transition to `searching` (`WAIT_FOR_NEW_REPORT`). Whenever a new report is submitted, `resume_waiting_investigations_for_new_report()` automatically re-evaluates compatible open cases and notifies owners when matches emerge.
