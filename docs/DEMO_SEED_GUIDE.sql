-- ============================================================================
-- SkillBridge Safe Bootstrap & Fictional Demo Seed Guide
-- Run in Supabase Dashboard -> SQL Editor (never commit real passwords!)
-- ============================================================================

-- STEP 1: Register 3 accounts via the app UI (/login?mode=register) using your own private passwords:
--   1) Your Admin email       (e.g., admin-demo@example.com)
--   2) Your Assessor email    (e.g., assessor-demo@example.com)
--   3) Fictional Candidate    (e.g., ravi.kumar.demo@example.com, Full name: Ravi Kumar)

-- STEP 2: Promote the first Admin account safely (replace with your registered admin email):
update public.profiles
set role = 'admin',
    assessor_approved = true,
    full_name = 'Priya Nair (Admin)'
where email = 'REPLACE_WITH_ADMIN_EMAIL';

-- STEP 3: Promote and approve the Demo Assessor account (or do this inside /admin UI):
update public.profiles
set role = 'assessor',
    assessor_approved = true,
    full_name = 'Suresh Menon (Assessor)'
where email = 'REPLACE_WITH_ASSESSOR_EMAIL';

-- STEP 4: (Optional) Pre-fill fictional candidate Ravi Kumar's self-declaration
-- so you can immediately demonstrate Qualification-Pack Mapping & Assessment:
insert into public.candidate_profiles (
  user_id,
  trade,
  years_experience,
  work_history,
  claimed_skills,
  previous_training,
  self_declaration_notes,
  self_declaration_submitted,
  self_declaration_submitted_at
)
select
  p.id,
  'Electrician',
  5.0,
  '[
    {
      "id": "wh-ravi-1",
      "role": "Electrician''s Assistant",
      "employer_or_context": "Local Residential Electrical Contractor",
      "location": "Pune, Maharashtra",
      "duration_months": 36,
      "tasks_performed": "Assisted with single-phase concealed conduit wiring, switchboard termination, MCB distribution board mounting, and lighting circuits."
    },
    {
      "id": "wh-ravi-2",
      "role": "Independent Domestic Wireman (Informal)",
      "employer_or_context": "Self-employed",
      "location": "Pune, Maharashtra",
      "duration_months": 24,
      "tasks_performed": "Domestic fault finding with multimeter, inverter backup wiring, RCCB replacement, and socket earthing checks."
    }
  ]'::jsonb,
  array['single-phase wiring', 'mcb', 'distribution board', 'rccb', 'multimeter', 'earthing', 'fault finding', 'conduit', 'inverter'],
  'Learned on the job under a senior local electrician for 3 years; no formal trade certificate.',
  'I have 5 years of hands-on residential electrical experience and would like my practical skills evaluated against a structured rubric.',
  true,
  now()
from public.profiles p
where p.email = 'REPLACE_WITH_RAVI_EMAIL'
on conflict (user_id) do update set
  trade = excluded.trade,
  years_experience = excluded.years_experience,
  work_history = excluded.work_history,
  claimed_skills = excluded.claimed_skills,
  previous_training = excluded.previous_training,
  self_declaration_notes = excluded.self_declaration_notes,
  self_declaration_submitted = true,
  self_declaration_submitted_at = now();
