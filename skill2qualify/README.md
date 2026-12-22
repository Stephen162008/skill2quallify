# Skill2Qualify – Review 2 (Candidate-Facing Application)

**Team Name:** Team Restart  
**Institution:** Nadimpalli Satyanarayana Raju Institute of Technology (NSRIT)  
**Tagline:** *Turning Experience into Recognised Competencies.*

> **Important Project Boundaries:** Skill2Qualify is an AI-powered potential skill identification and preliminary qualification-mapping platform. It is **not** an online learning management system, practical examination authority, or official certification authority. AI-identified skills are **potential skills**, uploaded documents remain **Submitted (unverified)**, and final competency verification and official certification remain strictly with authorised human assessors and recognised Awarding Bodies.

---

## 1. Environment & Ollama Model Selection

- **Inspected Machine:** Windows 11, Python `3.12.10`, Node.js `v24.13.1`, NVIDIA GeForce RTX 5070 Ti Laptop GPU (12 GB VRAM), 32 GB RAM.
- **Ollama Setup:** Install from [https://ollama.com/](https://ollama.com/) and ensure Ollama is running (`http://127.0.0.1:11434`).
- **Selected Model:** `qwen2.5vl:7b` (6.0 GB, already installed locally — fits 100% inside 12 GB VRAM for fast structured JSON skill extraction without downloading a 26B model).
  - Configurable via `OLLAMA_MODEL` in `.env` (for lower-RAM laptops, `qwen2.5:3b` via `ollama pull qwen2.5:3b` is also supported).
- **Verify locally:**
  ```powershell
  ollama list
  ```

---

## 2. Project Structure

```text
skill2qualify/
├── backend/                  # Python 3.12 + FastAPI + SQLite (9 relational tables)
│   ├── app/
│   │   ├── ai/               # Local Ollama skill-extraction client & validator
│   │   ├── database/         # SQLite schema & idempotent seeding
│   │   ├── routes/           # Auth, Profile, Experiences, Evidence, Skills, Qualifications, Dashboard
│   │   ├── schemas/          # Pydantic request validation
│   │   ├── services/         # Scrypt auth tokens & rule-based qualification matching
│   │   └── main.py
│   └── requirements.txt
├── frontend/                 # React 19 + TypeScript + Vite + pure CSS design system
├── qualification_data/       # Sample Indian trade qualifications (unverified_sample)
├── uploads/                  # Private local evidence uploads (authenticated download only)
├── scripts/verify_e2e.py     # Automated Workflows A–H test suite
└── .env.example
```

---

## 3. Database & Qualification Dataset

- **SQLite Tables (9):** `users`, `candidate_profiles`, `experiences`, `evidence_files`, `skill_categories` (6 standard categories), `identified_skills`, `qualifications`, `qualification_competencies`, `qualification_matches`.
- **Sample Qualifications (`qualification_data/sample_qualifications.json`):** 4 illustrative Indian trade entries (**Electrician**, **Plumber**, **Automotive Service Technician**, **Welder**).
  - All 4 are explicitly marked `verification_status: "unverified_sample"`, with `qualification_code: null` and `nsqf_level: null` so no official codes or NSQF levels are fabricated.
  - Authoritative portals referenced for future verified imports: [https://www.nqr.gov.in/](https://www.nqr.gov.in/) and [https://ncvet.gov.in/](https://ncvet.gov.in/).

---

## 4. Exact Startup Commands

### Terminal 1 — Python FastAPI Backend (`http://127.0.0.1:8000`)
```powershell
cd skill2qualify\backend
.\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000 --reload
```

### Terminal 2 — React TypeScript Frontend (`http://localhost:5175`)
```powershell
cd skill2qualify\frontend
npm run dev
```

Open **`http://localhost:5175`** in your browser.

---

## 5. Offline vs Internet Behavior

- **Works locally / offline (after dependencies and Ollama model are installed):** Registration, Login, Experience submission/editing, Document upload/download, Local Ollama skill identification, Rule-based qualification mapping, SQLite persistence, and Candidate Dashboard.
- **Requires internet:** Initial `pip install` / `npm install`, initial `ollama pull` (if model not yet downloaded), and loading the optional Google Fonts stylesheet for `Inter` (falls back cleanly to `Arial` offline).

---

## 6. Complete Demonstration Workflow (Workflows A–H)

1. Open `http://localhost:5175` and click **Get Started** (`/register`).
2. Register a candidate with Name, Email, Mobile, State, District, and Password (saves to SQLite).
3. On the Candidate Dashboard (`/dashboard`), click **Add Experience** to open the 5-step wizard (`/dashboard/add-experience`).
4. Complete Steps 1–3 with realistic practical work details, attach a PDF/image in Step 4 (labelled **Submitted — Unverified**), and submit in Step 5.
5. Click **Identify Skills** — the FastAPI backend sends the experience to local Ollama (`qwen2.5vl:7b`), validates the structured JSON, stores categorised potential skills in SQLite, and runs the Python qualification matcher.
6. Visit **Skills Identified** (`/dashboard/skills`) to review categorised potential skills and mark feedback (**Accurate** / **Needs Correction**).
7. Visit **Qualification Options** (`/dashboard/qualifications`) to inspect preliminary matches, matching skills, missing requirements, and unverified sample notices.
8. Edit an experience in **My Experience** (`/dashboard/experience`) to observe the stale-results warning, then re-run skill identification to refresh.
