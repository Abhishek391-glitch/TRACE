# TRACE — Every Clue Matters

> **Report it. Let AI investigate. Verify it. Get it back.**

TRACE is an autonomous AI-powered Lost & Found detective built for the PromptWars × NIAT hackathon. Its visual design preserves the **Obsidian Intelligence** UI exported from Google Stitch (`ui/`), backed by a FastAPI + Python + NumPy agentic investigation engine, Google Gemini multimodal integration, React Flow evidence graph, Leaflet campus maps, and Supabase PostgreSQL/pgvector migrations.

---

## Repository Structure

```text
TRACE/
├── ui/                         # Read-only Google Stitch UI exports & design system tokens
├── frontend/                   # React + Vite + TypeScript + Tailwind + React Flow + Leaflet PWA
├── backend/                    # FastAPI server, AI agents, matching & NumPy deduction engine
├── supabase/migrations/        # PostgreSQL + pgvector + RLS schema (18 tables)
├── tests/                      # Automated pytest E2E tests & reranking evaluation benchmark
├── docs/ARCHITECTURE.md        # Technical architecture & signature innovations
├── UI_MAPPING.md               # Screen-by-screen mapping from ui/ to React routes
├── IMPLEMENTATION.md           # Phased implementation status checklist
└── .env.example                # Environment variable template
```

---

## Windows Startup Instructions

### 1. Configure Environment
Copy `.env.example` to `.env` (optional for local demo mode; add `GEMINI_API_KEY` to activate live Gemini `gemini-3.8-flash` & embeddings, and `SUPABASE_*` for cloud Postgres/Storage):

```powershell
Copy-Item .env.example .env
```

### 2. Start the Backend (FastAPI)
From the repository root in PowerShell:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```

> When `GEMINI_API_KEY` is not set, TRACE explicitly runs in `limited_local` mode using deterministic attribute extraction and local n-gram/color embeddings so all workflows remain testable without fabricating AI calls.

### 3. Start the Frontend (Vite + React PWA)
In a second PowerShell terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. The Vite dev server proxies `/api/*` requests directly to `http://localhost:8000`.

### 4. Production Build & Preview
```powershell
cd frontend
npm run build
npm run preview
```

---

## Demonstration Mode Walkthrough

TRACE launches in an isolated **Demonstration Workspace** (`Alex Rivera` owner persona, 13 realistic campus reports):

1. Open **My Cases** → **TRC-2048 (Missing Black Earbuds)** (reported without a photo).
2. View **Standard Investigation**: TRACE finds 3 competing black earbuds cases (`FND-4102`, `FND-4089`, `FND-3994`), recognizes ambiguity, and selects the highest Information-Gain question.
3. Click **See How AI Investigates** to inspect the interactive **React Flow Evidence Graph**, **Digital Item DNA**, 5 agent assessments, and real **Entropy $H(C)$ / Information Gain $IG(Q)$** metrics.
4. Submit a clue (e.g., *"Matte black with a light scuff mark on the top right corner and no carabiner"*) and watch candidate rankings update live.
5. Open **FND-4102** → **Claim & Verify Ownership** → submit private evidence (e.g., *"Only the right earbud is inside and tiny silver scratch on inside hinge"*).
6. Use the top-right account menu to **Switch to Finder (Maya)** → **Recovery** → **Approve Release & Issue Code**.
7. Switch back to **Owner (Alex)** → **Recovery** → enter the issued `TRC-XXXXXX` recovery code → **Confirm Item Collected**.
8. Open **TRC-2019 (Indigo Denim Jacket)** to see **Ongoing Search (Reverse Investigation)** and click **Simulate Matching Found Report** to trigger automatic investigation resumption.

---

## Automated Tests & Measured Evaluation

Run the full E2E test suite and ranking benchmark from the repository root:

```powershell
.\backend\.venv\Scripts\python.exe -m pytest tests/test_trace_e2e.py -v
.\backend\.venv\Scripts\python.exe tests/evaluate_reranking.py
```

### Measured Reranking Benchmark Results (`tests/evaluate_reranking.py`)
Evaluated on 4 synthetic multi-candidate ambiguous cases (3 lookalike candidates per case, executed in `limited_local` mode):
- **Similarity-Only Top-1 Accuracy**: `0/4 (0.0%)` | **MRR**: `0.417`
- **Information-Gain Clue-Based Reranking Top-1 Accuracy**: `4/4 (100.0%)` | **MRR**: `1.000`

**Limitations**: The evaluation dataset is a small synthetic 4-case benchmark designed to test attribute disambiguation; real-world campus variance, noisy lighting in photos, and ambiguous user descriptions require broader field evaluation with live `GEMINI_API_KEY` multimodal embeddings.

---

## Deployment Instructions

1. **Database**: Apply `supabase/migrations/001_initial_schema.sql` to your Supabase project (`pgvector` + 18 tables + Row-Level Security). Create a private storage bucket named `trace-private-evidence`.
2. **Backend**: Deploy `backend/` to Render, Railway, or Google Cloud Run with `uvicorn app.main:app --host 0.0.0.0 --port $PORT`, setting `GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and a strong `TRACE_AUTH_SECRET`.
3. **Frontend**: Run `npm run build` in `frontend/` and deploy `frontend/dist/` to Vercel, Netlify, or Firebase Hosting with `VITE_API_BASE_URL` pointing to your deployed FastAPI URL.
