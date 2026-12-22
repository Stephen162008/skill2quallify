# SkillBridge — AI-Assisted Skill Assessment Tool for Recognition of Prior Learning

**Problem Statement:** PS-EDU-01 (SIH Problem Statement ID: `26242`)

SkillBridge is a working prototype that helps trade assessors evaluate practical skills workers gained through informal work, apprenticeships, or self-learning — demonstrated with the **Electrician** trade.

> **Important Notice:** SkillBridge provides an assessment recommendation for an authorized human to review. It does **not** issue official certificates and is **not** affiliated with NCVET, MSDE, Skill India Digital, any assessment agency, or any awarding body. All seeded Electrician criteria are clearly marked as **Illustrative demo criteria**.

---

## Architecture & Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router v7, `lucide-react`
- **Backend & Storage:** Supabase PostgreSQL (Row Level Security on all public tables), Supabase Auth, Supabase Storage (`assessment-evidence` private bucket)
- **AI Assistance:** Supabase Edge Function (`deepseek-assess`) calling the DeepSeek API using server-side secrets (`DEEPSEEK_API_KEY`, `DEEPSEEK_MODEL`)
- **Offline & Sync:** Vite PWA (`vite-plugin-pwa` / Workbox service worker) + IndexedDB via Dexie (`SkillBridgeOfflineDB_v1`) with user-partitioned drafts, unique operation IDs, retry, and optimistic version conflict detection

---

## 1. Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and set your Supabase URL and **publishable** key (never use the `service_role` key in the browser):
   ```env
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
   ```
3. Run the development server:
   ```bash
   npm run dev
   ```
4. Build for production (also generates the PWA service worker in `dist/`):
   ```bash
   npm run build
   npm run preview
   ```

---

## 2. Supabase Configuration & First Admin Setup

The database migrations have already been applied to the configured Supabase project (`engtpfonsnciijqcfwoi`), including:
- Tables: `profiles`, `candidate_profiles`, `qualification_frameworks`, `framework_competencies`, `assessor_assignments`, `assessments`, `competency_evaluations`, `assessment_audit_logs`
- Private helper functions & triggers in schema `private` preventing non-admins from modifying `role` or `assessor_approved`, preventing public registration from creating privileged accounts, and preventing admins from silently impersonating assessors on sign-off.
- Private Storage bucket `assessment-evidence` with RLS policies.
- Seeded **Illustrative demo criteria** for two Electrician frameworks (`DEMO-EL-01`..`DEMO-EL-05` and `DEMO-EA-01`..`DEMO-EA-02`).

### Creating the First Admin & Demo Assessor Safely
Public registration creates **Candidate** accounts only. To bootstrap your first Admin and Demo Assessor without hardcoded public passwords:
1. Register your admin account and your demo assessor account through the app's `/login?mode=register` page (using your own private passwords).
2. In the Supabase Dashboard **SQL Editor**, run the promotion commands in [docs/DEMO_SEED_GUIDE.sql](docs/DEMO_SEED_GUIDE.sql) replacing the placeholder email addresses.
3. Once signed in as Admin, you can approve/disable assessors and assign candidates directly from `/admin`.

---

## 3. DeepSeek Edge Function & Secrets

The Edge Function source is at [supabase/functions/deepseek-assess/index.ts](supabase/functions/deepseek-assess/index.ts) and is deployed as `deepseek-assess` with JWT verification enabled.

Configure the DeepSeek secrets in Supabase Dashboard (**Edge Functions → Secrets**) or via Supabase CLI:
```bash
supabase secrets set DEEPSEEK_API_KEY="your-deepseek-api-key"
supabase secrets set DEEPSEEK_MODEL="deepseek-chat"
```
- The DeepSeek API key is **never** exposed in frontend code.
- DeepSeek evaluates **text observations only** (rubric criteria, candidate answers, checklist states, and assessor notes). If media is attached, assessors summarize what they observed in text.
- If `DEEPSEEK_API_KEY` is not set or the API times out, the UI displays a clear error state and the manual assessment workflow continues uninterrupted.

---

## 4. Testing Offline Capture & Sync

1. Build and serve the production PWA (`npm run build && npm run preview`) or run online first so the service worker caches the app shell.
2. Sign in online as an approved **Assessor** (first-time login requires internet).
3. Open an assigned candidate's assessment workspace (`/assessor/assessment/<id>`) once while online so the workspace and rubric are cached in IndexedDB for your user account.
4. Disconnect your internet (or toggle **Offline** in browser DevTools → Network).
5. Check practical checklist items, type assessor observations, choose a human decision, and click **Save offline draft**.
   - Status shows **Saved offline** and the header shows `1 pending`.
6. Reload the page while still offline — verify the draft and pending count persist.
7. Reconnect to the internet and click **Sync now** (or **Retry / Sync** on the Assessor Dashboard).
8. Verify the updated `competency_evaluations` row appears in Supabase and the audit log records `offline_sync_applied`.
9. Retry sync — unique `operationId` (`last_sync_op_id`) prevents duplicate writes.
10. Sign out with an unsynced draft: SkillBridge warns you and preserves the draft partitioned under your `ownerUserId`. Sign in as a different user and verify the first user's drafts are not visible.

---

## 5. Deploying & Demoing with Cloudflare

### Static Frontend on Cloudflare Pages
- Connect your Git repository to Cloudflare Pages.
- Build command: `npm run build`
- Build output directory: `dist`
- Add environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.

### Cloudflare Quick Tunnel (Live Hackathon Demo)
1. Start the local production preview (or dev server):
   ```bash
   npm run build
   npm run preview -- --port 4173 --host
   ```
2. Expose it with a free Cloudflare Quick Tunnel (no paid VPS or custom domain required):
   ```bash
   cloudflared tunnel --url http://localhost:4173
   ```
3. Share the generated `https://*.trycloudflare.com` URL.

---

## 6. Qualification Criteria Status

| Framework | Status | Official Codes / NSQF Level |
| --- | --- | --- |
| Domestic & Light Commercial Electrician (Illustrative Demo Framework) | **Illustrative demo criteria** (`is_verified = false`) | Intentionally omitted (`null`) |
| Electrical Assistant / Wireman Helper (Illustrative Demo Framework) | **Illustrative demo criteria** (`is_verified = false`) | Intentionally omitted (`null`) |

The database schema (`qualification_frameworks`) supports adding verified official frameworks later (`is_verified = true`, `source_name`, `qualification_code`, `framework_version`, `level_label`).

---

## 7. Known Limitations

- **Offline media uploads:** Text observations, structured question answers, practical checklists, and human decisions save and sync offline. Image/PDF attachments require an internet connection to upload to Supabase Storage.
- **First-time login:** Requires an internet connection to authenticate with Supabase Auth and cache the user's profile locally.
- **Cloud AI offline:** DeepSeek AI feedback requires an internet connection; offline assessors use the manual rubric workflow and can request AI review once back online.
- **No multimodal AI inspection:** DeepSeek is called with text evidence only; assessors inspect photos/videos themselves and record text observations.
- **Demo criteria:** Seeded electrician rubrics are illustrative only and have not been formally validated against an awarding body's official qualification pack.

---

## 8. Inter-Assessor Agreement Evaluation Plan

See [docs/EVALUATION_PLAN.md](docs/EVALUATION_PLAN.md) for the full protocol to evaluate inter-assessor reliability and assessment time before making any real-world claims.

---

## 9. 2–3 Minute Judge Demo Script

1. **Landing & Design (20s):** Open `/` and highlight the human-decision rule, the absence of fabricated claims, and the live Competency Assessment Sheet preview for fictional worker Ravi Kumar.
2. **Candidate Self-Declaration (30s):** Sign in as fictional candidate **Ravi Kumar** (`/candidate`), show his 5 years of electrician assistant work history and claimed skills clearly labelled **Self-declared** (never presented as verified).
3. **Admin Governance & RLS (25s):** Sign in as **Admin** (`/admin`), show assessor approval status, candidate-to-assessor assignment, and illustrative vs verified framework management.
4. **Qualification Mapping & Practical Workspace (40s):** Sign in as approved **Assessor** (`/assessor`), show the transparent rules-based matcher explaining *why* the Electrician framework was suggested, open Ravi's workspace, check off practical items, and enter assessor observations.
5. **Offline Capture & Sync (30s):** Toggle Offline in DevTools, edit `DEMO-EL-02`, click **Save offline draft**, reload to prove persistence in IndexedDB, reconnect, and click **Sync now**.
6. **DeepSeek Advisory AI + Override & Print Profile (35s):** Click **Request AI feedback** (shows structured summary, supported criteria, and missing evidence), demonstrate overriding the AI suggestion with a mandatory reason (logged in `assessment_audit_logs`), sign off the profile, and open the print-friendly **Competency Profile** (`/profile/<id>`) displaying *"Assessment recommendation for human review. This is not an official certificate."*
