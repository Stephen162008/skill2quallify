# Skill2Qualify — Turning Experience into Recognised Competencies

**Team Restart · Nadimpalli Satyanarayana Raju Institute of Technology (NSRIT)**

Skill2Qualify is an end-to-end **AI-assisted Recognition of Prior Learning (RPL) support, skill recognition, and competency assessment platform** built for individuals who gained practical skills through informal work, apprenticeships, or self-learning.

> **Platform Boundary Notice:** Skill2Qualify is an RPL support platform. It is **not** a learning management system, Assessment Agency (AA), or Awarding Body (AB), and it **does not independently issue official certificates**. AI-identified skills and semantic similarity scores are unverified suggestions only. Authorised human assessors verify demonstrated competencies, and recognised Awarding Bodies hold sole official certification authority.

---

## 1. Architecture & Mandatory Technology Stack

| Layer | Technology | Responsibility |
|---|---|---|
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS, React Router, Lucide Icons, PWA (`vite-plugin-pwa`) | Public Passport Seva-inspired institutional portal + 3 role workspaces (Candidate 13 sections, Assessor 14 sections, Administrator 19 sections) |
| **Backend** | Python 3.12, FastAPI, Pydantic, Uvicorn (`backend/app/`) | JWT-verified REST API, Ollama orchestration, MiniLM embeddings, Python Matching Engine, Gap Analysis, Offline Sync, 8 Institutional PDF Reports |
| **Database, Auth & Storage** | **Supabase ONLY** (PostgreSQL + Row Level Security + Auth + Private Storage Buckets) | Single source of truth for all users, experiences, evidence, qualifications, embeddings, matches, gaps, assessments, AB/AA directory, referrals, certificates, notifications, and audit logs |
| **Local LLM** | **Ollama — `gemma4:26b`** (`http://127.0.0.1:11434`) | Reads candidate work experience descriptions and extracts structured JSON potential skills into 6 categories; provides optional assessor advisory summaries |
| **Semantic Embeddings** | **Hugging Face — `sentence-transformers/all-MiniLM-L6-v2`** (ONNX Runtime + `tokenizers` + NumPy) | Computes 384-dimensional L2-normalized semantic embeddings for candidate skills and qualification competencies (persisted in Supabase `qualification_embeddings`) |
| **Matching & Gap Engine** | Dedicated Python Matching Engine (`backend/app/ai/matching_engine/` & `gap_analysis/`) | Combines MiniLM cosine similarity + configurable thresholds (`system_settings`) + keyword/trade alignment → classifies `potential_match`, `partial_match`, `unmatched`, and derives `competency_gaps` |
| **Offline Capture** | PWA Service Worker + IndexedDB (`Dexie`) | Offline candidate experience drafts & assessor evaluation drafts with idempotent sync queue, retry, and version conflict detection |

### End-to-End AI Processing Pipeline

```text
Candidate Experience
  → React Frontend → FastAPI Backend (Supabase JWT verified)
  → Ollama (gemma4:26b) → Structured Potential Skills JSON → Pydantic Validation → Supabase
  → Qualification Repository Retrieval (Supabase)
  → Hugging Face MiniLM (all-MiniLM-L6-v2, 384-d embeddings)
  → Python Matching Engine (configurable thresholds + rules) → Potential / Partial / Unmatched + Competency Gaps
  → Supabase Persistence → Candidate & Assessor Portals → Human Rubric Evaluation → AB Referral & Certificate Access
```

---

## 2. Prerequisites & Hardware Verification

Tested on:
- **OS:** Windows 11
- **CPU:** Intel Core Ultra 9 275HX (24 cores)
- **RAM:** 32 GB system RAM
- **GPU:** NVIDIA GeForce RTX 5070 Ti Laptop GPU (12 GB VRAM)
- **Node.js:** `v24.13.1`
- **Python:** `3.12.10`
- **Ollama:** `0.33.3` with `gemma4:26b` (~18 GB, offloads cleanly across 12 GB VRAM + 32 GB RAM)

---

## 3. Setup & Configuration

### A. Environment Variables
Copy `.env.example` to `.env.local` and fill in your Supabase URL and Publishable Key (never put a `service_role` key in frontend or `.env.local` — FastAPI forwards the authenticated user's Supabase JWT so PostgreSQL RLS is enforced on every query):

```powershell
Copy-Item .env.example .env.local
```

### B. Frontend Setup
```powershell
npm install
```

### C. Python FastAPI Backend Setup
```powershell
pip install -r backend/requirements.txt
```
> **Disk-space tip:** If your `C:` drive has limited space, set `HF_HOME=D:\Skill2Qualify_Cache\hf` (automatically used when `D:\` exists) so Hugging Face MiniLM ONNX weights (~86 MB) cache on `D:`.

### D. Supabase Database Migrations & Private Storage
All migrations live in `supabase/migrations/` (latest full-platform schema: `supabase/migrations/20261222000010_skill2qualify_full_platform.sql`).
Private Storage buckets configured with RLS:
- `candidate-documents` (10 MB, PDF/images)
- `assessment-evidence` (5 MB, PDF/images)
- `certificate-documents` (10 MB, PDF/images — Admin upload, Candidate read own via signed URL)
- `qualification-sources` (15 MB, PDF/JSON/CSV)
- `assessment-reports` (10 MB, PDF)

### E. Ollama (`gemma4:26b`) Setup
1. Install Ollama from https://ollama.com/
2. Verify `gemma4:26b` is installed:
   ```powershell
   ollama list
   ```
   If not installed:
   ```powershell
   ollama pull gemma4:26b
   ```

### F. Qualification Dataset & Official Sources
Seeded public reference qualifications (`supabase/seed/nqr_reference_qualifications.json`) include verified public NQR/SSC catalog references (such as `AMH/Q1947` Self Employed Tailor, `PSS/Q6001` Electrician Domestic Solutions, `ELE/Q5804` Electrician – Industrial Automation, and `PSC/Q0104` Plumber – General) with source URLs and explicit separation between **public catalog metadata** and **illustrative scoring rubrics pending official AB/AA upload**. Administrators can also import additional qualifications in JSON format via **Admin → Qualification Repository**.

---

## 4. Running the Application Locally

Open **two PowerShell terminals** in the project root:

**Terminal 1 — Python FastAPI Backend (port 8000):**
```powershell
npm run backend
```
*(or `python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000`)*

**Terminal 2 — React + Vite Frontend (port 5174):**
```powershell
npm run dev
```

Open **http://localhost:5174** in your browser. Vite proxies `/api/*` directly to FastAPI on `http://127.0.0.1:8000`.

---

## 5. Running Automated Tests & Checks

```powershell
# Python AI, MiniLM, Matching Engine, PDF, and Security tests
python -m unittest discover -s backend/tests -v

# TypeScript typecheck & Vite production + PWA build
npm run typecheck
npm run build
```

---

## 6. Three Role-Based Portals

1. **Candidate / Worker Portal (`/candidate`):** 13 sections — My Dashboard, My Experience (5-step wizard + offline draft sync), My Documents, Skills Identified (`gemma4:26b`), Qualification Options (MiniLM + Python Matching Engine), Skills Yet to Be Demonstrated, My Competency Report (PDF), My Assessments, My Referrals, My Certificates (3 hybrid methods), My Notifications, My Profile, Help & Support.
2. **Authorised Assessor Portal (`/assessor`):** 14 sections — Dashboard, Assigned Candidates, Experience Review, Evidence Verification, Skills & Mapping Review (Accept/Correct/Reject with audit log), Qualification Framework Access, Assessment Management, Assessment Scheduling, Rubric Evaluation & Competency Verification (offline-capable), Assessment Reports (PDF), Assessment History, Notifications, My Profile.
3. **Platform Administrator Console (`/admin`):** 19 sections — Dashboard (11 live Supabase metrics), User/Candidate/Assessor Management, Awarding Body & Assessment Agency Management, Qualification Repository (with JSON import & MiniLM reindex), Qualification Requirements, Assessment Framework & Version Management, Rubric Management, Assessment Monitoring, Referral Management, Assessment Outcome Tracking, Hybrid Certificate Management, Reports & Analytics (PDF), Audit Logs, Notifications Management, Offline Synchronisation Monitor, System Settings (configurable matching thresholds).

---

## 7. Known Limitations & External Dependencies
- **Internet requirements:** Supabase Auth, PostgreSQL, and Storage are cloud-hosted and require internet for initial login and cloud synchronization. Offline mode preserves drafts in IndexedDB and syncs once online.
- **Local AI inference:** Ollama `gemma4:26b` and Hugging Face MiniLM run locally on the host laptop. A separate phone accessing via tunnel cannot reach `localhost:11434` directly; requests must route through the authenticated FastAPI backend.
- **Official AB/AA rubrics & APIs:** Public NQR/SSC catalog listings do not automatically grant official AB/AA scoring authority or live AB certificate issuance APIs. Official rubrics and verified AB certificates are uploaded or linked by an authorised administrator.
