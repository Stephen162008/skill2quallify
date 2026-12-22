# SkillBridge — AI-Assisted Skill Assessment Tool for Recognition of Prior Learning

**Problem Statement:** PS-EDU-01 (SIH Problem Statement ID: `26242`)

SkillBridge is a working prototype that helps trade assessors evaluate practical skills workers gained through informal work, apprenticeships, or self-learning — demonstrated with the **Electrician** trade.

> **Important Notice:** SkillBridge provides an assessment recommendation for an authorized human to review. It does **not** issue official certificates and is **not** affiliated with NCVET, MSDE, Skill India Digital, any assessment agency, or any awarding body. All seeded Electrician criteria are clearly marked as **Illustrative demo criteria**.

---

## Architecture & Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router v7, `lucide-react`
- **Backend & Storage (Hosted Cloud):** Supabase PostgreSQL (Row Level Security on all public tables), Supabase Auth, Supabase Storage (`assessment-evidence` private bucket)
- **Qualification Mapping:** Transparent rules-based TypeScript matcher (`src/lib/matcher.ts`) using trade, work-task keywords, and years of experience (not embeddings or a trained ML model)
- **Local AI Assistance:** Local Node.js + TypeScript HTTP backend (`server/ai-server.ts`, bound to `127.0.0.1:8787`) connecting to local **Ollama** (`http://127.0.0.1:11434`) running `gemma4:26b` — with **no** cloud AI fallback
- **Offline Drafts & Sync:** Vite PWA (`vite-plugin-pwa` / Workbox service worker) + IndexedDB via Dexie (`SkillBridgeOfflineDB_v1`) with user-partitioned drafts, unique operation IDs, retry, and optimistic version conflict detection

---

## 1. Local Setup & Startup

### Prerequisites
- Node.js 24+ (runs `server/ai-server.ts` natively with TypeScript type stripping)
- Ollama installed locally on your laptop with `gemma4:26b` available

### Verify Ollama & Model
```powershell
ollama list
```
Confirm `gemma4:26b` appears in the list. If Ollama is not running, start the Ollama desktop app or run `ollama serve`.

### Configure Environment
1. Install dependencies:
   ```powershell
   npm install
   ```
2. Copy `.env.example` to `.env.local` and set your hosted Supabase URL and **publishable** key (never use `service_role` in browser code):
   ```env
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
   VITE_LOCAL_AI_URL=/api/local-ai
   AI_SERVER_HOST=127.0.0.1
   AI_SERVER_PORT=8787
   OLLAMA_BASE_URL=http://127.0.0.1:11434
   OLLAMA_MODEL=gemma4:26b
   OLLAMA_TIMEOUT_MS=180000
   ```

### Start SkillBridge + Local AI Backend
Open **two terminals** in the project folder:

**Terminal 1 — Local Ollama AI backend (localhost only):**
```powershell
npm run ai:server
```
Listens on `http://127.0.0.1:8787`. Vite proxies `/api/local-ai/*` to this local server automatically.

**Terminal 2 — SkillBridge frontend:**
- Development mode:
  ```powershell
  npm run dev
  ```
  Open `http://localhost:5173`.
- Production PWA preview (recommended for offline testing & demos):
  ```powershell
  npm run build
  npm run preview -- --port 4173 --host
  ```
  Open `http://localhost:4173`.

---

## 2. Supabase Configuration & First Admin Setup

The database migrations are applied to the SkillBridge Supabase project (`engtpfonsnciijqcfwoi`), including:
- 8 RLS-enabled tables: `profiles`, `candidate_profiles`, `qualification_frameworks`, `framework_competencies`, `assessor_assignments`, `assessments`, `competency_evaluations`, `assessment_audit_logs`
- Private helper functions & triggers preventing public registration from creating privileged roles, blocking non-admin role/approval edits, and preventing admins from silently impersonating assessors on sign-off.
- Private Storage bucket `assessment-evidence` with RLS policies.
- Seeded **Illustrative demo criteria** for two Electrician frameworks (`DEMO-EL-01`..`DEMO-EL-05` and `DEMO-EA-01`..`DEMO-EA-02`).

### Creating the First Admin & Demo Assessor Safely
1. Register your Admin, Demo Assessor, and fictional Candidate (Ravi Kumar) accounts via `/login?mode=register` using your own private passwords.
2. In the SkillBridge Supabase Dashboard **SQL Editor**, run [docs/DEMO_SEED_GUIDE.sql](docs/DEMO_SEED_GUIDE.sql) replacing the placeholder email addresses.
3. Sign in as Admin (`/admin`) to approve/disable assessors and assign candidates.

---

## 3. Local AI Security & Behavior

- **Authorization:** Every `/api/local-ai/health` and `/api/local-ai/assess` request requires a valid Supabase `Authorization: Bearer <token>` header. The local backend validates the token server-side with Supabase, verifies `role = 'assessor'` and `assessor_approved = true`, and verifies `assessments.assessor_id === user.id`. If Supabase cannot be reached to verify authorization, the endpoint **fails closed**.
- **Privacy & Safety:** Candidate answers and assessor observations are wrapped in `<EVIDENCE_DATA>` delimiters and treated strictly as data, never instructions. Candidate answers and PII are never written to server logs or audit logs.
- **No Cloud AI Fallback:** If Ollama is stopped, unreachable, missing `gemma4:26b`, times out, or returns malformed JSON, SkillBridge shows a clear error state and lets the assessor continue with the full manual assessment workflow.
- **Human Authority:** AI output is stored only in `ai_feedback` / `ai_requested_at` and never overwrites `human_decision`, `human_score`, `human_comments`, or `signed_off`.
- **Text-Only Analysis:** Local AI evaluates text observations, checklist states, and candidate answers only. Do not expect direct image/video inspection; assessors describe observed media in text notes.

---

## 4. What Runs Locally vs What Still Requires Internet

SkillBridge is a **hybrid** setup — it is **not** fully air-gapped:

| Capability | Where It Runs | Internet Needed? |
| --- | --- | --- |
| Ollama model inference (`gemma4:26b`) | Locally on your Windows laptop (`127.0.0.1:11434`) | No (model already installed locally) |
| Local AI backend (`server/ai-server.ts`) | Locally on your Windows laptop (`127.0.0.1:8787`) | **Yes, to verify Supabase JWT & assessor assignment** (fails closed if offline) |
| App shell & offline assessment drafts | Locally in browser PWA cache & IndexedDB (`Dexie`) | No (after opening the assessment once while online) |
| Authentication, PostgreSQL database, File Storage | Hosted Supabase Cloud | **Yes** (for first-time login, cloud sync, file upload, and final sign-off) |

---

## 5. Testing Offline Capture & Sync

1. Run `npm run build` and `npm run preview -- --port 4173 --host`.
2. Sign in online as an approved **Assessor** (first-time login requires internet).
3. Open an assigned candidate's assessment workspace (`/assessor/assessment/<id>`) once while online so the workspace and rubric are cached in IndexedDB for your user account.
4. Disconnect your internet (or toggle **Offline** in browser DevTools → Network).
5. Check practical checklist items, enter assessor observations, choose a human decision, and click **Save offline draft**.
6. Reload while offline — verify the draft and pending sync badge persist.
7. Reconnect and click **Sync now** (or **Retry / Sync** on `/assessor`).
8. Verify the updated `competency_evaluations` row appears in Supabase and `assessment_audit_logs` records `offline_sync_applied`.
9. Retry sync — unique `operationId` (`last_sync_op_id`) prevents duplicate writes.
10. Sign out with an unsynced draft: SkillBridge warns you and keeps drafts partitioned by `ownerUserId` so another account cannot see them.

---

## 6. Cloudflare Quick Tunnel & Multi-Device Demo Limitations

- **Supported local AI setup:** Local AI feedback (`gemma4:26b`) is designed for the assessor browser running on your Windows laptop (`http://localhost:5173` or `http://localhost:4173`) alongside `npm run ai:server` and Ollama.
- **Another phone/laptop on Cloudflare Quick Tunnel:**
  - Never expose Ollama (`11434`) directly to the internet.
  - A browser on another device cannot reach your laptop's Ollama using its own `localhost`.
  - By default, `server/ai-server.ts` binds only to `127.0.0.1:8787` and enforces a strict localhost-only `ALLOWED_ORIGINS` list, so **cross-origin requests from a `*.trycloudflare.com` URL are blocked by default** (`403`).
  - If you expose `npm run preview -- --port 4173 --host` via `cloudflared tunnel --url http://localhost:4173`:
    - Candidate, Assessor manual workflow, Admin, and offline drafts work from another device.
    - Local AI feedback is **disabled by default** from tunnel origins unless you explicitly add that exact temporary tunnel origin to `ALLOWED_ORIGINS` in `.env.local` and restart `npm run ai:server` (every request still requires a valid approved-assessor Supabase JWT).
- **Static Cloudflare Pages deployment:** Static hosting has no local AI backend. Manual assessment, qualification mapping, offline drafts, and Supabase sync work normally; the Local AI panel will show `Local service unavailable` and allow manual completion.

---

## 7. Known Limitations

- **Hardware & model size:** `gemma4:26b` is ~18.6 GB on disk (`Q4_K_M`). On a 12 GB VRAM laptop GPU (RTX 5070 Ti) with 32 GB RAM, Ollama splits layers across GPU and CPU/RAM; first-load latency can take tens of seconds.
- **Text-only AI feedback:** Attached images/PDFs are stored in Supabase Storage for human review only and are not passed to the model.
- **Offline media uploads & sign-off:** Text observations, checklists, and draft decisions save offline; file uploads, first-time login, cloud sync, and final sign-off require internet.
- **Illustrative criteria:** Seeded electrician criteria are illustrative demo criteria (`is_verified = false`) and must be replaced with verified qualification packs before operational use.

---

## 8. 2–3 Minute Judge Demo Script

1. **Landing & Design (20s):** Open `/` and show the human-decision rule, real workshop photography, and the sample skill sheet for fictional worker Ravi Kumar.
2. **Candidate Experience (30s):** Sign in as fictional candidate **Ravi Kumar** (`/candidate`) showing his 5 years of electrician experience clearly labelled **Self-declared**.
3. **Admin Governance & RLS (20s):** Sign in as **Admin** (`/admin`) showing assessor approval, candidate-to-assessor assignment, and illustrative vs verified frameworks.
4. **Qualification Mapping & Practical Workspace (35s):** Sign in as approved **Assessor** (`/assessor`), show the transparent rules-based matcher explaining why the Electrician framework was suggested, open Ravi's workspace, check off practical items, and enter observations.
5. **Local Ollama AI (`gemma4:26b`) + Override (40s):** Show the **Local AI assistance** panel (`gemma4:26b`, `Local service ready`), click **Request local AI feedback**, show the structured summary and missing evidence, demonstrate overriding the AI suggestion with a mandatory reason (logged to `assessment_audit_logs`), and sign off.
6. **Offline Capture & Print Profile (35s):** Toggle Offline in DevTools, save a draft to IndexedDB, reload to show persistence, reconnect and sync, then open the print-friendly **Competency Profile** (`/profile/<id>`) displaying *"Assessment recommendation for human review. This is not an official certificate."*
