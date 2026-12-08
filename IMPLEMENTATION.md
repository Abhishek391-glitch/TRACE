# TRACE — Implementation Checklist (`IMPLEMENTATION.md`)

> Product philosophy: *"Report it. Let AI investigate. Verify it. Get it back."*

## Phase 1 — UI Analysis
- [x] Extract & inspect entire `ui/` folder (13 Stitch HTML screens + `trace_obsidian_intelligence.md`)
- [x] Document color, typography, spacing, radius, and motion tokens
- [x] Map all 13 Stitch screens to React Router routes
- [x] Identify reusable components and missing functional screens
- [x] Write `UI_MAPPING.md` without modifying `ui/`

## Phase 2 — Frontend Foundation
- [x] Scaffold `frontend/` with Vite + React + TypeScript + Tailwind CSS (Obsidian Intelligence config)
- [x] Extract static visual assets from Stitch exports into `frontend/public/assets/`
- [x] Implement reusable Stitch component library (`AppShell`, `StatusBadge`, `ProgressStepper`, `ItemCard`, `CaseCard`, `PhotoUploader`, `CampusMap`)
- [x] Build all 13 Stitch pages + Auth, Account Settings, Public Item Details, Finder Approval, Offline fallback
- [x] Verify responsive desktop (`1280px`) & mobile (`390px`) layouts + TypeScript/Vite build

## Phase 3 — Backend Foundation
- [x] Create `supabase/migrations/001_initial_schema.sql` with all 18 tables, pgvector extension, indexes, and RLS policies
- [x] Scaffold `backend/` FastAPI application with Pydantic v2 schemas, auth middleware, storage service, and dual-mode persistence (SQLite zero-blocker local store + Supabase schema)
- [x] Implement Reports (`lost` / `found`), Private Evidence, Image upload/authorized retrieval, Explore search/filters, and My Cases endpoints
- [x] Connect frontend forms, Explore Items, and My Cases to live FastAPI endpoints

## Phase 4 — AI Intelligence
- [x] Implement `gemini_service.py` using `google-genai` SDK (multimodal image & text Item DNA extraction, structured JSON outputs, embeddings, prompt-injection-hardened system instructions, explicit limited-mode fallback when `GEMINI_API_KEY` is absent)
- [x] Implement Digital Item DNA builder (preserving `unknown` attributes, tracking `evidence_source`, `reliability`, `confirmed_by_user`, `visibility`)
- [x] Implement `matching_engine.py` with configurable weights (Visual 30%, Semantic 25%, Distinctive attributes 25%, Location Haversine/zone 12%, Timestamp 8%), missing-modality normalization, and contradiction penalties

## Phase 5 — Agentic Investigation
- [x] Implement persisted event-driven orchestrator state machine with bounded jobs, idempotency keys, and permitted action validation
- [x] Implement specialized agents (`IdentityAgent`, `DetectiveAgent`, `SkepticAgent`, `ClueDiscoveryAgent`, `VerificationAgent`, `RecoveryAgent`)
- [x] Implement `deduction_engine.py` in NumPy: entropy `H(C)`, expected information gain `IG(Q)`, unknown/no-match hypothesis, uncalibrated heuristic warning, `"I don't remember"` handling without penalty, configurable question cap, zero private-answer leakage
- [x] Implement Reverse Investigation & automatic re-evaluation when new reports arrive

## Phase 6 — Investigation Interface
- [x] Wire Standard Investigation screen (`/cases/:caseId`) to live investigation state, single active question, clue submission, candidate rankings, and activity timeline
- [x] Wire Ongoing Search screen (`/cases/:caseId/searching`) and Possible Match Details (`/cases/:caseId/matches/:matchId`)
- [x] Build Advanced Investigation Workspace (`/cases/:caseId/advanced`) with interactive React Flow graph, zoom/fit/graph-list toggle, Item DNA sidebar, Detective & Skeptic assessments, and Information Gain breakdown

## Phase 7 — Verification and Recovery
- [x] Implement Double-Blind Private Ownership Check (`/cases/:caseId/verify/:claimId`) with attempt limits, contradiction detection, and human review escalation
- [x] Implement polled Notifications (`/notifications`) organized into Action Required & Updates with read/unread states
- [x] Implement Finder Approval flow and Secure Recovery (`/recovery`) with CSPRNG recovery codes, TTL expiration, attempt limits, atomic code consumption, Leaflet safe handover map, and audit logging
- [x] Wire Successful Recovery (`/recovery/:caseId/complete`)

## Phase 8 — Testing, Demo Mode, Evaluation & PWA
- [x] Seed isolated Demonstration Mode workspace (13 realistic items including 3 competing black wireless earbuds cases, lookalikes, and a no-match jacket scenario that resumes when a matching found report is submitted)
- [x] Implement PWA manifest, TRACE icons, standalone config, camera-friendly uploads, and safe offline fallback (no caching of private evidence or recovery codes)
- [x] Write & run automated `pytest` suite covering all 18 required scenarios + prompt injection + unauthorized access + code reuse
- [x] Create labelled evaluation dataset and run similarity-only vs. clue-based reranking benchmark
- [x] Write `README.md`, `.env.example`, `docs/ARCHITECTURE.md`, Windows startup & deployment instructions, and verify full app running end-to-end
