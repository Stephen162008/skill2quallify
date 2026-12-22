-- Skill2Qualify Full RPL Platform Schema Migration
-- Target Supabase Project: engtpfonsnciijqcfwoi
-- Non-destructive extension of existing tables + normalized institutional, AI, matching, referral, certificate, and sync tables.

-- ============================================================================
-- 1. EXTEND EXISTING TABLES SAFELY
-- ============================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS state text DEFAULT '',
  ADD COLUMN IF NOT EXISTS district text DEFAULT '',
  ADD COLUMN IF NOT EXISTS education_background text DEFAULT '',
  ADD COLUMN IF NOT EXISTS occupational_background text DEFAULT '',
  ADD COLUMN IF NOT EXISTS preferred_language text DEFAULT 'English';

-- Promote requested admin account (safe idempotent update)
UPDATE public.profiles
SET role = 'admin', account_status = 'active', updated_at = now()
WHERE id = 'be69da11-9722-4cb5-87e6-38cb3156078b';

-- ============================================================================
-- 2. RBAC CATALOG, SYSTEM SETTINGS & AI MODEL CONFIGURATIONS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.roles_catalog (
  role_key text PRIMARY KEY,
  display_name text NOT NULL,
  description text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.permissions_catalog (
  permission_key text PRIMARY KEY,
  category text NOT NULL,
  description text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.role_permissions (
  role_key text NOT NULL REFERENCES public.roles_catalog(role_key) ON DELETE CASCADE,
  permission_key text NOT NULL REFERENCES public.permissions_catalog(permission_key) ON DELETE CASCADE,
  PRIMARY KEY (role_key, permission_key)
);

CREATE TABLE IF NOT EXISTS public.system_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  description text NOT NULL DEFAULT '',
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ai_model_configurations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pipeline_stage text NOT NULL UNIQUE,
  provider text NOT NULL,
  model_name text NOT NULL,
  endpoint_url text NOT NULL DEFAULT '',
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- 3. INSTITUTIONAL MANAGEMENT: AWARDING BODIES & ASSESSMENT AGENCIES
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.awarding_bodies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  name text NOT NULL,
  organisation_type text NOT NULL DEFAULT 'Sector Skill Council / Awarding Body',
  official_website text NOT NULL DEFAULT '',
  contact_email text NOT NULL DEFAULT '',
  contact_phone text NOT NULL DEFAULT '',
  recognition_reference text NOT NULL DEFAULT '',
  recognition_status text NOT NULL DEFAULT 'reference_listed',
  relationship_disclaimer text NOT NULL DEFAULT 'Public directory reference only — no partnership or endorsement implied.',
  source_document_url text NOT NULL DEFAULT '',
  verification_status text NOT NULL DEFAULT 'public_reference_verified',
  last_verified_at timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.assessment_agencies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  name text NOT NULL,
  organisation_type text NOT NULL DEFAULT 'Assessment Agency',
  official_website text NOT NULL DEFAULT '',
  contact_email text NOT NULL DEFAULT '',
  contact_phone text NOT NULL DEFAULT '',
  empanelment_reference text NOT NULL DEFAULT '',
  associated_ab_ids uuid[] NOT NULL DEFAULT '{}',
  assessment_procedures text NOT NULL DEFAULT '',
  sop_notes text NOT NULL DEFAULT '',
  checklist_summary text NOT NULL DEFAULT '',
  relationship_disclaimer text NOT NULL DEFAULT 'Public directory reference only — no partnership or endorsement implied.',
  verification_status text NOT NULL DEFAULT 'illustrative_demo',
  last_verified_at timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Extend qualification_frameworks & framework_competencies
ALTER TABLE public.qualification_frameworks
  ADD COLUMN IF NOT EXISTS sector text DEFAULT '',
  ADD COLUMN IF NOT EXISTS occupation text DEFAULT '',
  ADD COLUMN IF NOT EXISTS nsqf_level text,
  ADD COLUMN IF NOT EXISTS nqr_code text,
  ADD COLUMN IF NOT EXISTS awarding_body_id uuid REFERENCES public.awarding_bodies(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS assessment_agency_id uuid REFERENCES public.assessment_agencies(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS source_url text DEFAULT '',
  ADD COLUMN IF NOT EXISTS source_document_path text DEFAULT '',
  ADD COLUMN IF NOT EXISTS download_date date,
  ADD COLUMN IF NOT EXISTS effective_date date,
  ADD COLUMN IF NOT EXISTS verification_status text DEFAULT 'illustrative_demo',
  ADD COLUMN IF NOT EXISTS learning_outcomes jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS assessment_methods text[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS evidence_requirements text DEFAULT '',
  ADD COLUMN IF NOT EXISTS sop_notes text DEFAULT '',
  ADD COLUMN IF NOT EXISTS rubric_config jsonb DEFAULT '{"scale_min":0,"scale_max":4,"rubric_status":"illustrative_pending_ab_upload","levels":[{"score":0,"level":"Not demonstrated"},{"score":1,"level":"Below requirement"},{"score":2,"level":"Partially demonstrated"},{"score":3,"level":"Competent"},{"score":4,"level":"Highly competent"}]}'::jsonb;

ALTER TABLE public.framework_competencies
  ADD COLUMN IF NOT EXISTS unit_code text DEFAULT '',
  ADD COLUMN IF NOT EXISTS performance_criteria jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS assessment_method text DEFAULT 'Practical demonstration & oral viva',
  ADD COLUMN IF NOT EXISTS evidence_requirement text DEFAULT '',
  ADD COLUMN IF NOT EXISTS max_marks integer DEFAULT 4,
  ADD COLUMN IF NOT EXISTS weight numeric(5,2) DEFAULT 1.0,
  ADD COLUMN IF NOT EXISTS rubric_levels jsonb DEFAULT '[{"score":0,"level":"Not demonstrated"},{"score":1,"level":"Below requirement"},{"score":2,"level":"Partially demonstrated"},{"score":3,"level":"Competent"},{"score":4,"level":"Highly competent"}]'::jsonb;

CREATE TABLE IF NOT EXISTS public.framework_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  framework_id uuid NOT NULL REFERENCES public.qualification_frameworks(id) ON DELETE CASCADE,
  version_label text NOT NULL,
  change_summary text NOT NULL DEFAULT '',
  rubric_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  competencies_snapshot jsonb NOT NULL DEFAULT '[]'::jsonb,
  source_url text NOT NULL DEFAULT '',
  is_current boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_framework_versions_framework_id ON public.framework_versions(framework_id);

-- Extend assessments & competency_evaluations
ALTER TABLE public.assessments
  ADD COLUMN IF NOT EXISTS framework_version_id uuid REFERENCES public.framework_versions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS scheduled_at timestamptz,
  ADD COLUMN IF NOT EXISTS schedule_location text DEFAULT '',
  ADD COLUMN IF NOT EXISTS schedule_mode text DEFAULT 'in_person',
  ADD COLUMN IF NOT EXISTS assessment_instructions text DEFAULT '',
  ADD COLUMN IF NOT EXISTS aa_coordination_ref text DEFAULT '',
  ADD COLUMN IF NOT EXISTS theoretical_notes text DEFAULT '',
  ADD COLUMN IF NOT EXISTS practical_notes text DEFAULT '',
  ADD COLUMN IF NOT EXISTS total_score numeric(6,2),
  ADD COLUMN IF NOT EXISTS max_total_score numeric(6,2),
  ADD COLUMN IF NOT EXISTS submission_reference text DEFAULT '',
  ADD COLUMN IF NOT EXISTS submitted_at timestamptz,
  ADD COLUMN IF NOT EXISTS ab_decision_status text DEFAULT 'not_submitted',
  ADD COLUMN IF NOT EXISTS ab_decision_notes text DEFAULT '';

ALTER TABLE public.competency_evaluations
  ADD COLUMN IF NOT EXISTS rubric_level integer,
  ADD COLUMN IF NOT EXISTS max_marks integer DEFAULT 4,
  ADD COLUMN IF NOT EXISTS score_change_reason text DEFAULT '';

-- ============================================================================
-- 4. NORMALIZED CANDIDATE EXPERIENCES & EXTENDED EVIDENCE / SKILLS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.experiences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  experience_type text NOT NULL DEFAULT 'employment'
    CHECK (experience_type IN ('employment','apprenticeship','informal_work','self_learning','independent_practical_work','other')),
  job_role text NOT NULL,
  occupation text NOT NULL DEFAULT '',
  organisation text NOT NULL DEFAULT '',
  location text NOT NULL DEFAULT '',
  start_date date,
  end_date date,
  duration_months integer NOT NULL DEFAULT 1 CHECK (duration_months >= 0),
  activities text NOT NULL DEFAULT '',
  tasks_performed text NOT NULL DEFAULT '',
  tools_used text NOT NULL DEFAULT '',
  techniques_applied text NOT NULL DEFAULT '',
  responsibilities text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('draft','submitted')),
  client_operation_id text UNIQUE,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_experiences_user_id ON public.experiences(user_id);

ALTER TABLE public.candidate_evidence_files
  ADD COLUMN IF NOT EXISTS experience_id uuid REFERENCES public.experiences(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS assessor_remarks text DEFAULT '',
  ADD COLUMN IF NOT EXISTS linked_competency_id uuid REFERENCES public.framework_competencies(id) ON DELETE SET NULL;

ALTER TABLE public.candidate_identified_skills
  ADD COLUMN IF NOT EXISTS experience_id uuid REFERENCES public.experiences(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS analysis_run_id uuid,
  ADD COLUMN IF NOT EXISTS tools_mentioned text[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS source_excerpt text DEFAULT '',
  ADD COLUMN IF NOT EXISTS assessor_review_status text DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS assessor_review_reason text DEFAULT '',
  ADD COLUMN IF NOT EXISTS assessor_reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS assessor_reviewed_at timestamptz;

-- ============================================================================
-- 5. AI ANALYSIS HISTORY, MINILM EMBEDDINGS, MATCHES & COMPETENCY GAPS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.ai_analysis_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  experience_id uuid REFERENCES public.experiences(id) ON DELETE SET NULL,
  pipeline_stage text NOT NULL CHECK (pipeline_stage IN ('skill_extraction','semantic_matching','assessor_feedback','embedding_index')),
  model_provider text NOT NULL,
  model_name text NOT NULL,
  status text NOT NULL CHECK (status IN ('completed','failed')),
  skills_count integer NOT NULL DEFAULT 0,
  raw_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  error_message text NOT NULL DEFAULT '',
  duration_ms integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_analysis_history_user_id ON public.ai_analysis_history(user_id);

CREATE TABLE IF NOT EXISTS public.qualification_embeddings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  framework_id uuid NOT NULL REFERENCES public.qualification_frameworks(id) ON DELETE CASCADE,
  competency_id uuid NOT NULL REFERENCES public.framework_competencies(id) ON DELETE CASCADE,
  model_name text NOT NULL,
  text_hash text NOT NULL,
  source_text text NOT NULL,
  dimensions integer NOT NULL DEFAULT 384,
  embedding jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (competency_id, model_name)
);

CREATE INDEX IF NOT EXISTS idx_qual_embeddings_framework_id ON public.qualification_embeddings(framework_id);

CREATE TABLE IF NOT EXISTS public.qualification_matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  framework_id uuid NOT NULL REFERENCES public.qualification_frameworks(id) ON DELETE CASCADE,
  framework_version text NOT NULL DEFAULT '1.0',
  engine_version text NOT NULL DEFAULT '1.0.0',
  embedding_model text NOT NULL DEFAULT 'sentence-transformers/all-MiniLM-L6-v2',
  overall_score numeric(5,4) NOT NULL DEFAULT 0,
  classification text NOT NULL DEFAULT 'unmatched'
    CHECK (classification IN ('potential_match','partial_match','unmatched','requires_human_review','assessor_verified')),
  matched_count integer NOT NULL DEFAULT 0,
  partial_count integer NOT NULL DEFAULT 0,
  unmatched_count integer NOT NULL DEFAULT 0,
  competency_breakdown jsonb NOT NULL DEFAULT '[]'::jsonb,
  explanation text NOT NULL DEFAULT '',
  assessor_review_status text NOT NULL DEFAULT 'pending'
    CHECK (assessor_review_status IN ('pending','accepted','corrected','rejected')),
  assessor_notes text NOT NULL DEFAULT '',
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  is_stale boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, framework_id)
);

CREATE INDEX IF NOT EXISTS idx_qual_matches_user_id ON public.qualification_matches(user_id);
CREATE INDEX IF NOT EXISTS idx_qual_matches_framework_id ON public.qualification_matches(framework_id);

CREATE TABLE IF NOT EXISTS public.competency_gaps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  match_id uuid REFERENCES public.qualification_matches(id) ON DELETE CASCADE,
  framework_id uuid NOT NULL REFERENCES public.qualification_frameworks(id) ON DELETE CASCADE,
  competency_id uuid REFERENCES public.framework_competencies(id) ON DELETE SET NULL,
  competency_code text NOT NULL DEFAULT '',
  competency_title text NOT NULL,
  performance_criteria jsonb NOT NULL DEFAULT '[]'::jsonb,
  related_experience text NOT NULL DEFAULT '',
  matched_skill_name text NOT NULL DEFAULT '',
  similarity_score numeric(5,4) NOT NULL DEFAULT 0,
  gap_status text NOT NULL DEFAULT 'unmatched' CHECK (gap_status IN ('partial_match','unmatched','missing_evidence')),
  missing_evidence text NOT NULL DEFAULT '',
  demonstration_requirement text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_competency_gaps_user_id ON public.competency_gaps(user_id);
CREATE INDEX IF NOT EXISTS idx_competency_gaps_match_id ON public.competency_gaps(match_id);

-- ============================================================================
-- 6. REFERRALS & HYBRID CERTIFICATES
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.referrals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referral_reference text UNIQUE NOT NULL,
  candidate_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  assessment_id uuid REFERENCES public.assessments(id) ON DELETE SET NULL,
  framework_id uuid REFERENCES public.qualification_frameworks(id) ON DELETE SET NULL,
  awarding_body_id uuid REFERENCES public.awarding_bodies(id) ON DELETE SET NULL,
  assessment_agency_id uuid REFERENCES public.assessment_agencies(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'initiated'
    CHECK (status IN ('draft','initiated','submitted_to_aa','assessment_completed','submitted_to_ab','ab_under_review','certified_by_ab','not_certified','closed')),
  external_update text NOT NULL DEFAULT '',
  next_action text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  referred_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  referral_date timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_referrals_candidate_id ON public.referrals(candidate_id);

CREATE TABLE IF NOT EXISTS public.referral_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referral_id uuid NOT NULL REFERENCES public.referrals(id) ON DELETE CASCADE,
  previous_status text NOT NULL DEFAULT '',
  new_status text NOT NULL,
  note text NOT NULL DEFAULT '',
  changed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_referral_history_referral_id ON public.referral_status_history(referral_id);

CREATE TABLE IF NOT EXISTS public.certificates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  candidate_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  framework_id uuid REFERENCES public.qualification_frameworks(id) ON DELETE SET NULL,
  assessment_id uuid REFERENCES public.assessments(id) ON DELETE SET NULL,
  referral_id uuid REFERENCES public.referrals(id) ON DELETE SET NULL,
  awarding_body_id uuid REFERENCES public.awarding_bodies(id) ON DELETE SET NULL,
  certificate_number text NOT NULL DEFAULT '',
  issue_date date,
  certification_decision_status text NOT NULL DEFAULT 'pending_ab_decision'
    CHECK (certification_decision_status IN ('pending_ab_decision','approved_by_ab','not_approved','revoked')),
  document_availability text NOT NULL DEFAULT 'not_available'
    CHECK (document_availability IN ('not_available','uploaded_pdf','official_portal_link','ab_api_pending')),
  integration_method text NOT NULL DEFAULT 'official_portal_link'
    CHECK (integration_method IN ('verified_upload','official_portal_link','ab_api_future')),
  storage_path text NOT NULL DEFAULT '',
  original_filename text NOT NULL DEFAULT '',
  official_portal_url text NOT NULL DEFAULT '',
  source_verification_status text NOT NULL DEFAULT 'unverified'
    CHECK (source_verification_status IN ('unverified','verified_by_admin','flagged')),
  verification_method text NOT NULL DEFAULT '',
  verified_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  verified_at timestamptz,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_certificates_candidate_id ON public.certificates(candidate_id);

CREATE TABLE IF NOT EXISTS public.certificate_verification_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  certificate_id uuid NOT NULL REFERENCES public.certificates(id) ON DELETE CASCADE,
  action text NOT NULL,
  status_after text NOT NULL,
  notes text NOT NULL DEFAULT '',
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cert_verif_history_cert_id ON public.certificate_verification_history(certificate_id);

-- ============================================================================
-- 7. NOTIFICATIONS, GENERATED REPORTS, AUDIT LOGS & SYNC RECORDS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category text NOT NULL DEFAULT 'system'
    CHECK (category IN ('assessment','referral','certificate','evidence_request','system')),
  title text NOT NULL,
  message text NOT NULL,
  link_path text NOT NULL DEFAULT '',
  is_read boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON public.notifications(user_id);

CREATE TABLE IF NOT EXISTS public.generated_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_type text NOT NULL,
  target_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  assessment_id uuid REFERENCES public.assessments(id) ON DELETE SET NULL,
  referral_id uuid REFERENCES public.referrals(id) ON DELETE SET NULL,
  certificate_id uuid REFERENCES public.certificates(id) ON DELETE SET NULL,
  generated_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_generated_reports_target ON public.generated_reports(target_user_id);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_role text NOT NULL DEFAULT 'system',
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL DEFAULT '',
  summary text NOT NULL DEFAULT '',
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS public.sync_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  operation_id text UNIQUE NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'synced' CHECK (status IN ('synced','conflict','failed')),
  local_version integer NOT NULL DEFAULT 1,
  server_version integer NOT NULL DEFAULT 1,
  conflict_details jsonb NOT NULL DEFAULT '{}'::jsonb,
  resolved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sync_records_user_id ON public.sync_records(user_id);

-- ============================================================================
-- 8. GRANTS & ROW LEVEL SECURITY POLICIES
-- ============================================================================

-- Explicit Data API grants
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.roles_catalog,
  public.permissions_catalog,
  public.role_permissions,
  public.system_settings,
  public.ai_model_configurations,
  public.awarding_bodies,
  public.assessment_agencies,
  public.framework_versions,
  public.experiences,
  public.ai_analysis_history,
  public.qualification_embeddings,
  public.qualification_matches,
  public.competency_gaps,
  public.referrals,
  public.referral_status_history,
  public.certificates,
  public.certificate_verification_history,
  public.notifications,
  public.generated_reports,
  public.audit_logs,
  public.sync_records
TO authenticated;

-- Public read-only catalog grants for public Qualification Explorer
GRANT SELECT ON
  public.qualification_frameworks,
  public.framework_competencies,
  public.awarding_bodies,
  public.assessment_agencies,
  public.framework_versions
TO anon;

-- Enable RLS on all new tables
ALTER TABLE public.roles_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_model_configurations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.awarding_bodies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_agencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.framework_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.experiences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_analysis_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qualification_embeddings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qualification_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.competency_gaps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referral_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificate_verification_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.generated_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sync_records ENABLE ROW LEVEL SECURITY;

-- Public catalog select policies (active frameworks/AB/AA visible to anon & authenticated)
DROP POLICY IF EXISTS "frameworks_select_public" ON public.qualification_frameworks;
CREATE POLICY "frameworks_select_public" ON public.qualification_frameworks
  FOR SELECT TO anon USING (is_active = true);

DROP POLICY IF EXISTS "competencies_select_public" ON public.framework_competencies;
CREATE POLICY "competencies_select_public" ON public.framework_competencies
  FOR SELECT TO anon USING (true);

DROP POLICY IF EXISTS "ab_select_all" ON public.awarding_bodies;
CREATE POLICY "ab_select_all" ON public.awarding_bodies
  FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "ab_admin_write" ON public.awarding_bodies;
CREATE POLICY "ab_admin_write" ON public.awarding_bodies
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'));

DROP POLICY IF EXISTS "aa_select_all" ON public.assessment_agencies;
CREATE POLICY "aa_select_all" ON public.assessment_agencies
  FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "aa_admin_write" ON public.assessment_agencies;
CREATE POLICY "aa_admin_write" ON public.assessment_agencies
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'));

DROP POLICY IF EXISTS "fw_versions_select_all" ON public.framework_versions;
CREATE POLICY "fw_versions_select_all" ON public.framework_versions
  FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "fw_versions_admin_write" ON public.framework_versions;
CREATE POLICY "fw_versions_admin_write" ON public.framework_versions
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'));

-- RBAC & settings tables
DROP POLICY IF EXISTS "roles_cat_select" ON public.roles_catalog;
CREATE POLICY "roles_cat_select" ON public.roles_catalog FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "perms_cat_select" ON public.permissions_catalog;
CREATE POLICY "perms_cat_select" ON public.permissions_catalog FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "role_perms_select" ON public.role_permissions;
CREATE POLICY "role_perms_select" ON public.role_permissions FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "sys_settings_select" ON public.system_settings;
CREATE POLICY "sys_settings_select" ON public.system_settings FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "sys_settings_admin_write" ON public.system_settings;
CREATE POLICY "sys_settings_admin_write" ON public.system_settings
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'));

DROP POLICY IF EXISTS "ai_models_select" ON public.ai_model_configurations;
CREATE POLICY "ai_models_select" ON public.ai_model_configurations FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "ai_models_admin_write" ON public.ai_model_configurations;
CREATE POLICY "ai_models_admin_write" ON public.ai_model_configurations
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'));

-- Experiences: candidate own CRUD; assigned assessor & admin read
DROP POLICY IF EXISTS "experiences_own_all" ON public.experiences;
CREATE POLICY "experiences_own_all" ON public.experiences
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "experiences_assessor_admin_select" ON public.experiences;
CREATE POLICY "experiences_assessor_admin_select" ON public.experiences
  FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin')
    OR EXISTS (
      SELECT 1 FROM public.assessor_assignments aa
      JOIN public.profiles p ON p.id = (SELECT auth.uid())
      WHERE aa.candidate_id = experiences.user_id
        AND aa.assessor_id = (SELECT auth.uid())
        AND p.role = 'assessor' AND p.assessor_approved = true
    )
  );

-- Allow assigned assessor to update verification remarks on candidate_evidence_files
DROP POLICY IF EXISTS "cand_evidence_assessor_update" ON public.candidate_evidence_files;
CREATE POLICY "cand_evidence_assessor_update" ON public.candidate_evidence_files
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.assessor_assignments aa
      JOIN public.profiles p ON p.id = (SELECT auth.uid())
      WHERE aa.candidate_id = candidate_evidence_files.user_id
        AND aa.assessor_id = (SELECT auth.uid())
        AND p.role = 'assessor' AND p.assessor_approved = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.assessor_assignments aa
      JOIN public.profiles p ON p.id = (SELECT auth.uid())
      WHERE aa.candidate_id = candidate_evidence_files.user_id
        AND aa.assessor_id = (SELECT auth.uid())
        AND p.role = 'assessor' AND p.assessor_approved = true
    )
  );

-- Allow assigned assessor to update review status on candidate_identified_skills
DROP POLICY IF EXISTS "cand_skills_assessor_update" ON public.candidate_identified_skills;
CREATE POLICY "cand_skills_assessor_update" ON public.candidate_identified_skills
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.assessor_assignments aa
      JOIN public.profiles p ON p.id = (SELECT auth.uid())
      WHERE aa.candidate_id = candidate_identified_skills.user_id
        AND aa.assessor_id = (SELECT auth.uid())
        AND p.role = 'assessor' AND p.assessor_approved = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.assessor_assignments aa
      JOIN public.profiles p ON p.id = (SELECT auth.uid())
      WHERE aa.candidate_id = candidate_identified_skills.user_id
        AND aa.assessor_id = (SELECT auth.uid())
        AND p.role = 'assessor' AND p.assessor_approved = true
    )
  );

-- AI analysis history
DROP POLICY IF EXISTS "ai_hist_own" ON public.ai_analysis_history;
CREATE POLICY "ai_hist_own" ON public.ai_analysis_history
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "ai_hist_admin_assessor" ON public.ai_analysis_history;
CREATE POLICY "ai_hist_admin_assessor" ON public.ai_analysis_history
  FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin')
    OR EXISTS (
      SELECT 1 FROM public.assessor_assignments aa
      WHERE aa.candidate_id = ai_analysis_history.user_id AND aa.assessor_id = (SELECT auth.uid())
    )
  );

-- Qualification embeddings: readable by authenticated, writable by authenticated (computed deterministically from public competencies by FastAPI)
DROP POLICY IF EXISTS "qual_emb_select" ON public.qualification_embeddings;
CREATE POLICY "qual_emb_select" ON public.qualification_embeddings FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "qual_emb_write" ON public.qualification_embeddings;
CREATE POLICY "qual_emb_write" ON public.qualification_embeddings
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.account_status = 'active'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.account_status = 'active'));

-- Qualification matches: candidate own CRUD; assigned assessor select+update review; admin select
DROP POLICY IF EXISTS "qual_matches_own" ON public.qualification_matches;
CREATE POLICY "qual_matches_own" ON public.qualification_matches
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "qual_matches_assessor_admin_select" ON public.qualification_matches;
CREATE POLICY "qual_matches_assessor_admin_select" ON public.qualification_matches
  FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin')
    OR EXISTS (
      SELECT 1 FROM public.assessor_assignments aa
      JOIN public.profiles p ON p.id = (SELECT auth.uid())
      WHERE aa.candidate_id = qualification_matches.user_id
        AND aa.assessor_id = (SELECT auth.uid())
        AND p.role = 'assessor' AND p.assessor_approved = true
    )
  );

DROP POLICY IF EXISTS "qual_matches_assessor_update" ON public.qualification_matches;
CREATE POLICY "qual_matches_assessor_update" ON public.qualification_matches
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.assessor_assignments aa
      JOIN public.profiles p ON p.id = (SELECT auth.uid())
      WHERE aa.candidate_id = qualification_matches.user_id
        AND aa.assessor_id = (SELECT auth.uid())
        AND p.role = 'assessor' AND p.assessor_approved = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.assessor_assignments aa
      JOIN public.profiles p ON p.id = (SELECT auth.uid())
      WHERE aa.candidate_id = qualification_matches.user_id
        AND aa.assessor_id = (SELECT auth.uid())
        AND p.role = 'assessor' AND p.assessor_approved = true
    )
  );

-- Competency gaps
DROP POLICY IF EXISTS "comp_gaps_own" ON public.competency_gaps;
CREATE POLICY "comp_gaps_own" ON public.competency_gaps
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "comp_gaps_assessor_admin_select" ON public.competency_gaps;
CREATE POLICY "comp_gaps_assessor_admin_select" ON public.competency_gaps
  FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin')
    OR EXISTS (
      SELECT 1 FROM public.assessor_assignments aa
      WHERE aa.candidate_id = competency_gaps.user_id AND aa.assessor_id = (SELECT auth.uid())
    )
  );

-- Referrals & history
DROP POLICY IF EXISTS "referrals_candidate_select" ON public.referrals;
CREATE POLICY "referrals_candidate_select" ON public.referrals
  FOR SELECT TO authenticated USING (candidate_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "referrals_assessor_select" ON public.referrals;
CREATE POLICY "referrals_assessor_select" ON public.referrals
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.assessor_assignments aa WHERE aa.candidate_id = referrals.candidate_id AND aa.assessor_id = (SELECT auth.uid())));
DROP POLICY IF EXISTS "referrals_admin_all" ON public.referrals;
CREATE POLICY "referrals_admin_all" ON public.referrals
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'));

DROP POLICY IF EXISTS "ref_hist_select" ON public.referral_status_history;
CREATE POLICY "ref_hist_select" ON public.referral_status_history
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.referrals r
      WHERE r.id = referral_status_history.referral_id
        AND (r.candidate_id = (SELECT auth.uid()) OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'))
    )
  );
DROP POLICY IF EXISTS "ref_hist_admin_write" ON public.referral_status_history;
CREATE POLICY "ref_hist_admin_write" ON public.referral_status_history
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'));

-- Certificates & verification history
DROP POLICY IF EXISTS "certs_candidate_select" ON public.certificates;
CREATE POLICY "certs_candidate_select" ON public.certificates
  FOR SELECT TO authenticated USING (candidate_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "certs_admin_all" ON public.certificates;
CREATE POLICY "certs_admin_all" ON public.certificates
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'));

DROP POLICY IF EXISTS "cert_hist_select" ON public.certificate_verification_history;
CREATE POLICY "cert_hist_select" ON public.certificate_verification_history
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.certificates c
      WHERE c.id = certificate_verification_history.certificate_id
        AND (c.candidate_id = (SELECT auth.uid()) OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'))
    )
  );
DROP POLICY IF EXISTS "cert_hist_admin_insert" ON public.certificate_verification_history;
CREATE POLICY "cert_hist_admin_insert" ON public.certificate_verification_history
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'));

-- Notifications
DROP POLICY IF EXISTS "notif_own_select" ON public.notifications;
CREATE POLICY "notif_own_select" ON public.notifications
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()) OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'));
DROP POLICY IF EXISTS "notif_own_update" ON public.notifications;
CREATE POLICY "notif_own_update" ON public.notifications
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "notif_insert_staff" ON public.notifications;
CREATE POLICY "notif_insert_staff" ON public.notifications
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND (p.role = 'admin' OR (p.role = 'assessor' AND p.assessor_approved = true)))
  );

-- Generated reports
DROP POLICY IF EXISTS "reports_own_or_admin" ON public.generated_reports;
CREATE POLICY "reports_own_or_admin" ON public.generated_reports
  FOR SELECT TO authenticated
  USING (
    target_user_id = (SELECT auth.uid())
    OR generated_by = (SELECT auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin')
  );
DROP POLICY IF EXISTS "reports_insert_auth" ON public.generated_reports;
CREATE POLICY "reports_insert_auth" ON public.generated_reports
  FOR INSERT TO authenticated
  WITH CHECK (generated_by = (SELECT auth.uid()));

-- Unified audit logs (append-only for authenticated actors; readable by admin & own actor)
DROP POLICY IF EXISTS "audit_logs_select" ON public.audit_logs;
CREATE POLICY "audit_logs_select" ON public.audit_logs
  FOR SELECT TO authenticated
  USING (
    actor_id = (SELECT auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin')
  );
DROP POLICY IF EXISTS "audit_logs_insert" ON public.audit_logs;
CREATE POLICY "audit_logs_insert" ON public.audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (actor_id = (SELECT auth.uid()));

-- Sync records
DROP POLICY IF EXISTS "sync_records_own" ON public.sync_records;
CREATE POLICY "sync_records_own" ON public.sync_records
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "sync_records_admin_select" ON public.sync_records;
CREATE POLICY "sync_records_admin_select" ON public.sync_records
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'));

-- Allow admin to update external AB decision status / submission ref on assessments (NOT competency_evaluations)
DROP POLICY IF EXISTS "assessments_admin_update_external" ON public.assessments;
CREATE POLICY "assessments_admin_update_external" ON public.assessments
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'));

-- ============================================================================
-- 9. PRIVATE SUPABASE STORAGE BUCKETS & POLICIES
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('candidate-documents', 'candidate-documents', false, 10485760, ARRAY['image/jpeg','image/png','image/webp','application/pdf']),
  ('certificate-documents', 'certificate-documents', false, 10485760, ARRAY['application/pdf','image/jpeg','image/png']),
  ('qualification-sources', 'qualification-sources', false, 15728640, ARRAY['application/pdf','application/json','text/csv','text/plain']),
  ('assessment-reports', 'assessment-reports', false, 10485760, ARRAY['application/pdf'])
ON CONFLICT (id) DO NOTHING;

-- candidate-documents: candidate CRUD in own <uid>/* folder; assigned assessor & admin read
DROP POLICY IF EXISTS "cand_docs_own_all" ON storage.objects;
CREATE POLICY "cand_docs_own_all" ON storage.objects
  FOR ALL TO authenticated
  USING (bucket_id = 'candidate-documents' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text)
  WITH CHECK (bucket_id = 'candidate-documents' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);

DROP POLICY IF EXISTS "cand_docs_staff_read" ON storage.objects;
CREATE POLICY "cand_docs_staff_read" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'candidate-documents'
    AND (
      EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin')
      OR EXISTS (
        SELECT 1 FROM public.assessor_assignments aa
        WHERE aa.candidate_id::text = (storage.foldername(name))[1]
          AND aa.assessor_id = (SELECT auth.uid())
      )
    )
  );

-- certificate-documents: admin full CRUD; candidate read own <uid>/* folder
DROP POLICY IF EXISTS "cert_docs_admin_all" ON storage.objects;
CREATE POLICY "cert_docs_admin_all" ON storage.objects
  FOR ALL TO authenticated
  USING (bucket_id = 'certificate-documents' AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'))
  WITH CHECK (bucket_id = 'certificate-documents' AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'));

DROP POLICY IF EXISTS "cert_docs_candidate_read" ON storage.objects;
CREATE POLICY "cert_docs_candidate_read" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'certificate-documents' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);

-- qualification-sources: admin CRUD; authenticated read
DROP POLICY IF EXISTS "qual_src_read" ON storage.objects;
CREATE POLICY "qual_src_read" ON storage.objects
  FOR SELECT TO authenticated USING (bucket_id = 'qualification-sources');
DROP POLICY IF EXISTS "qual_src_admin_all" ON storage.objects;
CREATE POLICY "qual_src_admin_all" ON storage.objects
  FOR ALL TO authenticated
  USING (bucket_id = 'qualification-sources' AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'))
  WITH CHECK (bucket_id = 'qualification-sources' AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'));

-- assessment-reports: admin & assessor write; own candidate read
DROP POLICY IF EXISTS "assess_rep_read" ON storage.objects;
CREATE POLICY "assess_rep_read" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'assessment-reports'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND (p.role = 'admin' OR (p.role = 'assessor' AND p.assessor_approved = true)))
    )
  );

-- ============================================================================
-- 10. SEED RBAC, SETTINGS, AI CONFIG, PUBLIC AB REFERENCES & NQR QUALIFICATIONS
-- ============================================================================

INSERT INTO public.roles_catalog (role_key, display_name, description) VALUES
  ('candidate', 'Candidate / Worker', 'Submits informal work experience, documents, explores AI-suggested qualification pathways, and views verified assessments and certificates.'),
  ('assessor', 'Authorised Assessor', 'Evaluates assigned candidates against applicable qualification frameworks and rubrics, reviews AI mappings, and records final human decisions.'),
  ('admin', 'Platform Administrator', 'Coordinates users, AB/AA directory records, qualification repository, frameworks, referrals, certificate verification, and audit logs.')
ON CONFLICT (role_key) DO NOTHING;

INSERT INTO public.system_settings (key, value, description) VALUES
  ('matching_thresholds', '{"potential_match_min": 0.58, "partial_match_min": 0.38, "keyword_boost_max": 0.12, "engine_version": "1.0.0", "note": "Configurable semantic similarity thresholds — not an official NSQF threshold."}'::jsonb, 'Configurable thresholds for the Python + MiniLM competency matching engine.'),
  ('data_retention', '{"draft_retention_days": 180, "audit_log_retention_days": 730}'::jsonb, 'Platform data retention policy configuration.'),
  ('platform_boundary_notice', '{"text": "Skill2Qualify is an RPL support platform. It does not independently issue official certificates. Final competency verification and certification remain with authorised assessors and recognised Awarding Bodies."}'::jsonb, 'Mandatory boundary statement displayed across portals and PDF reports.')
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.ai_model_configurations (pipeline_stage, provider, model_name, endpoint_url, config, is_active) VALUES
  ('skill_extraction', 'ollama', 'gemma4:26b', 'http://127.0.0.1:11434', '{"think": false, "temperature": 0.1, "num_ctx": 4096}'::jsonb, true),
  ('semantic_embeddings', 'huggingface', 'sentence-transformers/all-MiniLM-L6-v2', 'local-onnx-runtime', '{"dimensions": 384, "pooling": "mean", "normalize": true}'::jsonb, true)
ON CONFLICT (pipeline_stage) DO NOTHING;

-- Seed 4 real Indian Sector Skill Council Awarding Bodies (public directory references — NO partnership implied)
INSERT INTO public.awarding_bodies (slug, name, organisation_type, official_website, recognition_status, relationship_disclaimer, source_document_url, verification_status, last_verified_at)
VALUES
  ('amhssc', 'Apparel, Made-Ups & Home Furnishing Sector Skill Council (AMHSSC)', 'Sector Skill Council (NCVET Recognised AB Reference)', 'https://www.sscamh.com/', 'public_nqr_listed', 'Public directory reference only — Skill2Qualify is not affiliated with or endorsed by AMHSSC.', 'https://www.nqr.gov.in/', 'public_reference_verified', now()),
  ('pssc', 'Power Sector Skill Council (PSSC)', 'Sector Skill Council (NCVET Recognised AB Reference)', 'https://www.psscindia.org/', 'public_nqr_listed', 'Public directory reference only — Skill2Qualify is not affiliated with or endorsed by PSSC.', 'https://www.nqr.gov.in/', 'public_reference_verified', now()),
  ('essci', 'Electronics Sector Skills Council of India (ESSCI)', 'Sector Skill Council (NCVET Recognised AB Reference)', 'https://www.essc-india.org/', 'public_nqr_listed', 'Public directory reference only — Skill2Qualify is not affiliated with or endorsed by ESSCI.', 'https://www.nqr.gov.in/', 'public_reference_verified', now()),
  ('wmpsc', 'Water Management & Plumbing Skill Council (WMPSC)', 'Sector Skill Council (NCVET Recognised AB Reference)', 'https://www.wmpsc.in/', 'public_nqr_listed', 'Public directory reference only — Skill2Qualify is not affiliated with or endorsed by WMPSC.', 'https://www.nqr.gov.in/', 'public_reference_verified', now())
ON CONFLICT (slug) DO NOTHING;

-- Seed clearly labelled illustrative AA reference template
INSERT INTO public.assessment_agencies (slug, name, organisation_type, official_website, empanelment_reference, assessment_procedures, sop_notes, checklist_summary, relationship_disclaimer, verification_status)
VALUES
  ('demo-aa-template', 'Illustrative Assessment Agency Template (Configure Authorised AA)', 'Assessment Agency (Demo Template)', 'https://ncvet.gov.in/', 'PENDING-ADMIN-ENTRY', 'Conducts practical trade demonstration, oral viva, and evidence review per applicable AB framework.', 'Replace with verified empanelled Assessment Agency SOP before production use.', 'Verify candidate ID, safety PPE, practical task rubric, and signed assessor observation sheet.', 'Illustrative prototype template — configure actual empanelled Assessment Agency records.', 'illustrative_demo')
ON CONFLICT (slug) DO NOTHING;

-- Seed 4 Genuine Public NQR/SSC Qualification Reference Packs + Verified NOS Units
DO $$
DECLARE
  v_amhssc uuid;
  v_pssc uuid;
  v_essci uuid;
  v_wmpsc uuid;
  v_aa uuid;
  v_fw_tailor uuid;
  v_fw_elec_dom uuid;
  v_fw_elec_ind uuid;
  v_fw_plumber uuid;
BEGIN
  SELECT id INTO v_amhssc FROM public.awarding_bodies WHERE slug = 'amhssc';
  SELECT id INTO v_pssc FROM public.awarding_bodies WHERE slug = 'pssc';
  SELECT id INTO v_essci FROM public.awarding_bodies WHERE slug = 'essci';
  SELECT id INTO v_wmpsc FROM public.awarding_bodies WHERE slug = 'wmpsc';
  SELECT id INTO v_aa FROM public.assessment_agencies WHERE slug = 'demo-aa-template';

  -- 1. Self Employed Tailor (AMH/Q1947)
  INSERT INTO public.qualification_frameworks (
    slug, title, trade, sector, occupation, is_verified, source_status_label, source_name,
    qualification_code, nqr_code, framework_version, level_label, nsqf_level,
    awarding_body_id, assessment_agency_id, source_url, download_date, verification_status,
    description, matching_keywords, min_recommended_years,
    learning_outcomes, assessment_methods, evidence_requirements, sop_notes, is_active
  ) VALUES (
    'nqr-amh-q1947-self-employed-tailor',
    'Self Employed Tailor (NQR Public Reference)',
    'Tailor',
    'Apparel, Made-Ups & Home Furnishing',
    'Sewing / Tailoring',
    true,
    'Public NQR/SSC catalog reference (rubric illustrative)',
    'Apparel, Made-Ups & Home Furnishing Sector Skill Council (AMHSSC) / NQR',
    'AMH/Q1947',
    'QG-2.5-AP-01868-2024-V1.1-AMHSSC',
    'V1.1-2024',
    'NSQF Level 2.5',
    '2.5',
    v_amhssc,
    v_aa,
    'https://www.sscamh.com/',
    CURRENT_DATE,
    'public_reference_verified',
    'Drafts and cuts fabric, operates sewing machines to stitch dress materials and household textile items, performs inspections and fitting alterations, and maintains tailoring shop tools and safety.',
    ARRAY['tailor','sewing','stitching','fabric cutting','body measurement','garment','alteration','sewing machine','drafting','apparel','fitting'],
    1.0,
    '["Draft patterns and cut fabric according to body measurements","Operate sewing machines to stitch garments and household textiles","Inspect finished garments and carry out fitting alterations","Maintain tailoring tools, sewing machines, and workplace safety"]'::jsonb,
    ARRAY['Practical demonstration','Oral viva','Work sample inspection'],
    'Candidate garment samples, practical cutting & stitching demonstration, and assessor observation record. Note: Official AB/AA scoring rubric must be uploaded for formal certification.',
    'Verify latest active NQR version on nqr.gov.in / kaushalverse.ncvet.gov.in prior to official assessment.',
    true
  ) ON CONFLICT (slug) DO NOTHING;

  SELECT id INTO v_fw_tailor FROM public.qualification_frameworks WHERE slug = 'nqr-amh-q1947-self-employed-tailor';
  IF v_fw_tailor IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.framework_competencies WHERE framework_id = v_fw_tailor) THEN
    INSERT INTO public.framework_competencies (framework_id, code, unit_code, title, description, sort_order, performance_criteria, structured_questions, practical_checklist, rubric_guidance, assessment_method, evidence_requirement, max_marks, weight) VALUES
    (v_fw_tailor, 'AMH/N1947', 'AMH/N1947', 'Drafting and Cutting the Fabric', 'Take accurate body measurements, draft garment patterns, lay out fabric cleanly, and cut components with minimal wastage.', 1,
      '["Take accurate body measurements for standard garments","Prepare basic pattern drafts with seam allowances","Cut fabric safely and accurately along markings"]'::jsonb,
      '[{"id":"q1","prompt":"How do you record body measurements and calculate seam allowance before cutting fabric?"}]'::jsonb,
      '[{"id":"c1","label":"Measures accurately using measuring tape","required":true},{"id":"c2","label":"Cuts fabric cleanly following chalk/pattern markings","required":true}]'::jsonb,
      'Illustrative rubric pending official AMHSSC/AA upload: check measurement precision and fabric cutting accuracy.',
      'Practical demonstration & oral viva', 'Cut pattern sample + assessor checklist', 4, 1.5),
    (v_fw_tailor, 'AMH/N1948', 'AMH/N1948', 'Carry out the process of sewing for dress materials and common household items', 'Operate domestic or industrial sewing machines to stitch garments and common household textile items with even seams and proper tension.', 2,
      '["Thread and adjust sewing machine tension appropriately","Stitch seams evenly with correct stitch length and alignment","Finish hems, collars, and closures neatly"]'::jsonb,
      '[{"id":"q1","prompt":"How do you adjust thread tension and needle type for different fabric weights?"}]'::jsonb,
      '[{"id":"c1","label":"Operates sewing machine smoothly with even seam allowance","required":true},{"id":"c2","label":"Completes neat hem and seam finishing","required":true}]'::jsonb,
      'Illustrative rubric pending official AMHSSC/AA upload: inspect seam strength, alignment, and machine control.',
      'Practical demonstration', 'Stitched sample garment + assessor observation', 4, 1.5),
    (v_fw_tailor, 'AMH/N1949', 'AMH/N1949', 'Carry out inspections and alterations to adjust corrections for fittings', 'Inspect stitched garments for measurement accuracy and defects, and carry out fitting alterations cleanly.', 3,
      '["Check garment dimensions against customer measurements","Identify stitching defects or fit issues","Perform neat alterations without damaging fabric"]'::jsonb,
      '[{"id":"q1","prompt":"What checks do you perform before handing over a stitched or altered garment?"}]'::jsonb,
      '[{"id":"c1","label":"Identifies fit or seam defects accurately","required":true},{"id":"c2","label":"Executes clean fitting alteration","required":true}]'::jsonb,
      'Illustrative rubric pending official AMHSSC/AA upload: observe defect detection and alteration neatness.',
      'Practical inspection & oral viva', 'Altered garment check + assessor remarks', 4, 1.0),
    (v_fw_tailor, 'AMH/N0102', 'AMH/N0102', 'Maintain work area, tools and machines', 'Clean, oil, and maintain sewing machines, scissors, and work area safely.', 4,
      '["Clean and lubricate sewing machine components regularly","Store cutting tools safely after use","Keep tailoring workstation organised and hazard-free"]'::jsonb,
      '[{"id":"q1","prompt":"How do you maintain and oil a sewing machine to prevent thread breakage?"}]'::jsonb,
      '[{"id":"c1","label":"Demonstrates routine cleaning/oiling check","required":true}]'::jsonb,
      'Illustrative rubric pending official AMHSSC/AA upload: verify tool care and safe workstation habits.',
      'Oral viva & workstation observation', 'Assessor observation notes', 4, 0.75),
    (v_fw_tailor, 'AMH/N1950', 'AMH/N1950', 'Maintain health, safety, security in tailoring shop with Gender & PwD Sensitization', 'Follow electrical, needle, and scissor safety practices and maintain respectful, inclusive workplace conduct.', 5,
      '["Follow safe needle, iron, and electrical cord handling","Maintain inclusive, respectful behaviour with all customers and coworkers"]'::jsonb,
      '[{"id":"q1","prompt":"What electrical and sharp-tool safety precautions do you follow in a tailoring shop?"}]'::jsonb,
      '[{"id":"c1","label":"Follows safe needle/iron handling practices","required":true}]'::jsonb,
      'Illustrative rubric pending official AMHSSC/AA upload: check safety awareness and inclusive conduct.',
      'Oral viva & observation', 'Assessor safety checklist', 4, 0.75);
  END IF;

  -- 2. Electrician Domestic Solutions (PSS/Q6001)
  INSERT INTO public.qualification_frameworks (
    slug, title, trade, sector, occupation, is_verified, source_status_label, source_name,
    qualification_code, nqr_code, framework_version, level_label, nsqf_level,
    awarding_body_id, assessment_agency_id, source_url, download_date, verification_status,
    description, matching_keywords, min_recommended_years,
    learning_outcomes, assessment_methods, evidence_requirements, sop_notes, is_active
  ) VALUES (
    'nqr-pss-q6001-electrician-domestic',
    'Electrician Domestic Solutions (NQR Public Reference)',
    'Electrician',
    'Power',
    'Domestic Electrical Installation & Maintenance',
    true,
    'Public NQR/SSC catalog reference (rubric illustrative)',
    'Power Sector Skill Council (PSSC) / NQR',
    'PSS/Q6001',
    NULL,
    'Public-Ref-2024',
    'NSQF Level 3',
    '3',
    v_pssc,
    v_aa,
    'https://www.psscindia.org/',
    CURRENT_DATE,
    'public_reference_verified',
    'Installs and repairs domestic house wiring, mains distribution boards, circuit protection devices, and household electrical appliances while following power-sector health and safety procedures.',
    ARRAY['electrician','house wiring','domestic wiring','mcb','rccb','distribution board','earthing','fault repair','multimeter','appliance repair','switchboard','circuit'],
    1.5,
    '["Perform domestic house wiring and fault repair safely","Install and test mains distribution boards and protective devices","Maintain and repair common household electrical gadgets","Follow basic health and safety practices for power-related work"]'::jsonb,
    ARRAY['Practical demonstration','Oral viva','Safety checklist'],
    'Practical wiring board test, safe multimeter check, and assessor observation record. Official PSSC/AA rubric required for formal certification.',
    'Confirm current active NQR code and version on nqr.gov.in before formal assessment.',
    true
  ) ON CONFLICT (slug) DO NOTHING;

  SELECT id INTO v_fw_elec_dom FROM public.qualification_frameworks WHERE slug = 'nqr-pss-q6001-electrician-domestic';
  IF v_fw_elec_dom IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.framework_competencies WHERE framework_id = v_fw_elec_dom) THEN
    INSERT INTO public.framework_competencies (framework_id, code, unit_code, title, description, sort_order, performance_criteria, structured_questions, practical_checklist, rubric_guidance, assessment_method, evidence_requirement, max_marks, weight) VALUES
    (v_fw_elec_dom, 'PSS/N6001', 'PSS/N6001', 'Types of House wiring and fault repair in house wiring', 'Identify domestic wiring topologies, install conduit/casing wiring, and diagnose and repair common open/short circuit faults.', 1,
      '["Select correct cable gauge and colour coding for phase, neutral, and earth","Trace and repair open-circuit or loose-connection wiring faults safely"]'::jsonb,
      '[{"id":"q1","prompt":"How do you isolate supply and diagnose a tripping lighting circuit in a home?"}]'::jsonb,
      '[{"id":"c1","label":"Verifies dead circuit before touching conductors","required":true},{"id":"c2","label":"Uses correct wire gauge and tight terminations","required":true}]'::jsonb,
      'Illustrative rubric pending official PSSC/AA upload: safety isolation is mandatory.',
      'Practical demonstration & oral viva', 'Wiring board inspection + assessor checklist', 4, 1.5),
    (v_fw_elec_dom, 'PSS/N6002', 'PSS/N6002', 'Mains, distribution, controls, circuits and protection in house wiring', 'Wire single-phase distribution boards with isolator, RCCB/ELCB, MCBs, and proper earthing continuity.', 2,
      '["Connect MCB and RCCB protection devices correctly","Verify earthing continuity and polarity before energising"]'::jsonb,
      '[{"id":"q1","prompt":"Why are both an MCB and an RCCB used in a residential distribution board?"}]'::jsonb,
      '[{"id":"c1","label":"Terminates phase, neutral, and earth busbars cleanly","required":true},{"id":"c2","label":"Demonstrates RCCB test check","required":true}]'::jsonb,
      'Illustrative rubric pending official PSSC/AA upload: check protection device rating and earthing.',
      'Practical demonstration', 'Distribution board check + assessor notes', 4, 1.5),
    (v_fw_elec_dom, 'PSS/N6003', 'PSS/N6003', 'Maintenance & Repair of house hold electrical gadgets', 'Diagnose and safely service common household electrical appliances such as fans, irons, and water heaters.', 3,
      '["Test appliance continuity and insulation safely","Identify faulty switches, thermostats, or capacitors"]'::jsonb,
      '[{"id":"q1","prompt":"How do you test a ceiling fan capacitor or electric iron thermostat safely?"}]'::jsonb,
      '[{"id":"c1","label":"Disconnects mains before opening appliance housing","required":true}]'::jsonb,
      'Illustrative rubric pending official PSSC/AA upload.',
      'Practical demonstration & oral viva', 'Assessor observation notes', 4, 1.0),
    (v_fw_elec_dom, 'PSS/N2001', 'PSS/N2001', 'Use basic health and safety for power related work', 'Apply electrical PPE, lockout/tagout awareness, fire safety, and shock-response procedures.', 4,
      '["Inspect insulated tools and PPE before live-area work","State correct emergency response for electrical shock or fire"]'::jsonb,
      '[{"id":"q1","prompt":"What type of fire extinguisher should be used on an electrical panel fire?"}]'::jsonb,
      '[{"id":"c1","label":"Uses insulated tools and follows lockout verification","required":true}]'::jsonb,
      'Illustrative rubric pending official PSSC/AA upload.',
      'Oral viva & safety observation', 'Safety checklist', 4, 1.0);
  END IF;

  -- 3. Electrician (Industrial Automation) (ELE/Q5804)
  INSERT INTO public.qualification_frameworks (
    slug, title, trade, sector, occupation, is_verified, source_status_label, source_name,
    qualification_code, nqr_code, framework_version, level_label, nsqf_level,
    awarding_body_id, assessment_agency_id, source_url, download_date, verification_status,
    description, matching_keywords, min_recommended_years,
    learning_outcomes, assessment_methods, evidence_requirements, sop_notes, is_active
  ) VALUES (
    'nqr-ele-q5804-electrician-industrial',
    'Electrician – Industrial Automation (NQR Public Reference)',
    'Electrician',
    'Electronics',
    'Industrial Electrical & Automation Maintenance',
    true,
    'Public NQR/SSC catalog reference (rubric illustrative)',
    'Electronics Sector Skills Council of India (ESSCI) / NQR',
    'ELE/Q5804',
    NULL,
    'Public-Ref-2024',
    'NSQF Level 4',
    '4',
    v_essci,
    v_aa,
    'https://www.essc-india.org/',
    CURRENT_DATE,
    'public_reference_verified',
    'Plans, installs, tests, commissions, and troubleshoots industrial electrical and electronic subsystems, control panels, and relays in compliance with workplace safety standards.',
    ARRAY['industrial electrician','control panel','three phase','motor starter','plc','automation','fault finding','commissioning','contactor','relay','multimeter','clamp meter'],
    2.0,
    '["Plan and install industrial electrical and electronic subsystems","Test, commission, troubleshoot, and repair electrical faults","Apply workplace health and safety practices"]'::jsonb,
    ARRAY['Practical panel testing','Oral viva','Fault-finding demonstration'],
    'Panel wiring/troubleshooting observation and safety compliance check. Official ESSCI/AA rubric required for formal certification.',
    'Verify active version on nqr.gov.in prior to formal assessment.',
    true
  ) ON CONFLICT (slug) DO NOTHING;

  SELECT id INTO v_fw_elec_ind FROM public.qualification_frameworks WHERE slug = 'nqr-ele-q5804-electrician-industrial';
  IF v_fw_elec_ind IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.framework_competencies WHERE framework_id = v_fw_elec_ind) THEN
    INSERT INTO public.framework_competencies (framework_id, code, unit_code, title, description, sort_order, performance_criteria, structured_questions, practical_checklist, rubric_guidance, assessment_method, evidence_requirement, max_marks, weight) VALUES
    (v_fw_elec_ind, 'ELE/N5806', 'ELE/N5806', 'Planning, Design & Installation of electrical & electronics sub system', 'Interpret schematic diagrams and install industrial electrical control panels, contactors, and wiring subsystems.', 1,
      '["Read industrial wiring schematics and terminal markings","Mount and wire control components cleanly with proper ferruling"]'::jsonb,
      '[{"id":"q1","prompt":"How do you verify control circuit wiring against a schematic before power-up?"}]'::jsonb,
      '[{"id":"c1","label":"Interprets panel wiring schematic accurately","required":true}]'::jsonb,
      'Illustrative rubric pending official ESSCI/AA upload.',
      'Practical demonstration', 'Control panel inspection + assessor checklist', 4, 1.5),
    (v_fw_elec_ind, 'ELE/N5805', 'ELE/N5805', 'Testing, Commissioning, Maintenance, Fault Finding & Repair', 'Use multimeters and clamp meters to test, commission, diagnose faults, and repair industrial electrical equipment.', 2,
      '["Measure voltage, current, and continuity accurately","Isolate faulty relays, contactors, or overload trips systematically"]'::jsonb,
      '[{"id":"q1","prompt":"Walk through your step-by-step approach when a three-phase motor starter trips repeatedly."}]'::jsonb,
      '[{"id":"c1","label":"Demonstrates safe multimeter and clamp-meter usage","required":true}]'::jsonb,
      'Illustrative rubric pending official ESSCI/AA upload.',
      'Practical troubleshooting & viva', 'Fault log + assessor observation', 4, 1.5),
    (v_fw_elec_ind, 'ELE/N1002', 'ELE/N1002', 'Apply health and safety practices at the workplace', 'Follow lockout/tagout, PPE, ESD awareness, and emergency evacuation procedures.', 3,
      '["Apply LOTO procedures prior to maintenance","Use appropriate PPE and report hazards"]'::jsonb,
      '[{"id":"q1","prompt":"What lockout/tagout steps are required before servicing an industrial control cabinet?"}]'::jsonb,
      '[{"id":"c1","label":"Follows LOTO and PPE verification","required":true}]'::jsonb,
      'Illustrative rubric pending official ESSCI/AA upload.',
      'Oral viva & observation', 'Safety checklist', 4, 1.0);
  END IF;

  -- 4. Plumber - General (PSC/Q0104)
  INSERT INTO public.qualification_frameworks (
    slug, title, trade, sector, occupation, is_verified, source_status_label, source_name,
    qualification_code, nqr_code, framework_version, level_label, nsqf_level,
    awarding_body_id, assessment_agency_id, source_url, download_date, verification_status,
    description, matching_keywords, min_recommended_years,
    learning_outcomes, assessment_methods, evidence_requirements, sop_notes, is_active
  ) VALUES (
    'nqr-psc-q0104-plumber-general',
    'Plumber – General (NQR Public Reference)',
    'Plumber',
    'Water Management & Plumbing',
    'Plumbing Installation & Maintenance',
    true,
    'Public NQR/SSC catalog reference (rubric illustrative)',
    'Water Management & Plumbing Skill Council (WMPSC) / NQR',
    'PSC/Q0104',
    'QG-04-PL-03441-2024-V2-WMPS',
    'V2-2024',
    'NSQF Level 4',
    '4',
    v_wmpsc,
    v_aa,
    'https://www.wmpsc.in/',
    CURRENT_DATE,
    'public_reference_verified',
    'Installs and maintains residential and commercial water supply piping, drainage and sewage lines, sanitary fixtures, valves, and leak-free joints.',
    ARRAY['plumber','plumbing','cpvc','upvc','pvc pipe','sanitary fixture','drainage','sewage','water supply','leak repair','pipe threading','valve'],
    1.5,
    '["Install and pressure-test water supply pipelines","Install sanitary fixtures and drainage systems","Diagnose and repair leaks and plumbing blockages","Follow plumbing workplace health and safety standards"]'::jsonb,
    ARRAY['Practical pipework demonstration','Oral viva','Leak-test inspection'],
    'Pipe-joining demonstration, fixture installation check, and assessor observation. Official WMPSC/AA rubric required for formal certification.',
    'Verify active version on nqr.gov.in prior to formal assessment.',
    true
  ) ON CONFLICT (slug) DO NOTHING;

  SELECT id INTO v_fw_plumber FROM public.qualification_frameworks WHERE slug = 'nqr-psc-q0104-plumber-general';
  IF v_fw_plumber IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.framework_competencies WHERE framework_id = v_fw_plumber) THEN
    INSERT INTO public.framework_competencies (framework_id, code, unit_code, title, description, sort_order, performance_criteria, structured_questions, practical_checklist, rubric_guidance, assessment_method, evidence_requirement, max_marks, weight) VALUES
    (v_fw_plumber, 'PSC/Q0104-U1', 'PSC-WATER', 'Water supply piping installation and leak testing', 'Cut, join, and pressure-test CPVC, UPVC, and GI water supply lines and valves without leakage.', 1,
      '["Prepare clean square pipe cuts and solvent/threaded joints","Perform pressure/leak inspection after installation"]'::jsonb,
      '[{"id":"q1","prompt":"How do you ensure a leak-free CPVC solvent weld joint and test line pressure?"}]'::jsonb,
      '[{"id":"c1","label":"Prepares clean pipe joint with proper alignment","required":true},{"id":"c2","label":"Checks joints for leaks under water pressure","required":true}]'::jsonb,
      'Illustrative rubric pending official WMPSC/AA upload.',
      'Practical demonstration', 'Pipework sample + assessor checklist', 4, 1.5),
    (v_fw_plumber, 'PSC/Q0104-U2', 'PSC-SANITARY', 'Sanitary fixtures and drainage line installation', 'Install basins, traps, cisterns, and sloped drainage lines ensuring proper seal and flow.', 2,
      '["Maintain correct drainage gradient and water-seal trap","Mount sanitary fixtures securely without cracks or leaks"]'::jsonb,
      '[{"id":"q1","prompt":"Why is a P-trap or S-trap water seal essential in drainage fixtures?"}]'::jsonb,
      '[{"id":"c1","label":"Verifies trap seal and drainage flow","required":true}]'::jsonb,
      'Illustrative rubric pending official WMPSC/AA upload.',
      'Practical demonstration & viva', 'Assessor observation notes', 4, 1.5),
    (v_fw_plumber, 'PSC/N0136', 'PSC/N0136', 'Workplace health and safety practices in plumbing', 'Follow safe tool handling, hygiene, confined-space awareness, and PPE practices.', 3,
      '["Use gloves, goggles, and safe posture during pipe cutting/threading","Follow hygiene and waste disposal rules"]'::jsonb,
      '[{"id":"q1","prompt":"What PPE and hygiene precautions are required when clearing a blocked drainage line?"}]'::jsonb,
      '[{"id":"c1","label":"Uses appropriate PPE during task","required":true}]'::jsonb,
      'Illustrative rubric pending official WMPSC/AA upload.',
      'Oral viva & observation', 'Safety checklist', 4, 1.0);
  END IF;

  -- Create initial framework_versions snapshots for any framework missing one
  INSERT INTO public.framework_versions (framework_id, version_label, change_summary, rubric_snapshot, source_url, is_current)
  SELECT qf.id, COALESCE(qf.framework_version, '1.0'), 'Initial version snapshot', COALESCE(qf.rubric_config, '{}'::jsonb), COALESCE(qf.source_url, ''), true
  FROM public.qualification_frameworks qf
  WHERE NOT EXISTS (SELECT 1 FROM public.framework_versions fv WHERE fv.framework_id = qf.id);
END $$;
