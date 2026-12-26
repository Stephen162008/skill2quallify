export * from './database';

export type OrgStatus =
  | 'pending_verification'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'suspended'
  | 'inactive';

export interface OrgSupportingDoc {
  name: string;
  storage_path?: string;
  url?: string;
  doc_type?: string;
  uploaded_at: string;
}

export interface OrgMouRecord {
  title: string;
  partner_name: string;
  reference_no: string;
  valid_from?: string;
  valid_until?: string;
  notes?: string;
}

export interface AwardingBody {
  id: string;
  slug: string;
  name: string;
  organisation_type: string;
  official_website: string;
  contact_email: string;
  contact_phone: string;
  registered_address?: string;
  recognition_reference: string;
  recognition_status: string;
  relationship_disclaimer: string;
  source_document_url: string;
  verification_status: string;
  org_status?: OrgStatus;
  decision_reason?: string;
  authorised_sectors?: string[];
  authorised_trades?: string[];
  authorisation_valid_until?: string | null;
  supporting_documents?: OrgSupportingDoc[];
  mou_records?: OrgMouRecord[];
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  last_verified_at: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface AssessmentAgency {
  id: string;
  slug: string;
  name: string;
  organisation_type: string;
  official_website: string;
  contact_email: string;
  contact_phone: string;
  registered_address?: string;
  empanelment_reference: string;
  associated_ab_ids: string[];
  assessment_procedures: string;
  sop_notes: string;
  checklist_summary: string;
  relationship_disclaimer: string;
  verification_status: string;
  org_status?: OrgStatus;
  decision_reason?: string;
  authorised_sectors?: string[];
  authorised_trades?: string[];
  empanelment_valid_until?: string | null;
  assessment_capacity?: number;
  supporting_documents?: OrgSupportingDoc[];
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  last_verified_at: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface AbAaAssociation {
  id: string;
  awarding_body_id: string;
  assessment_agency_id: string;
  agreement_reference: string;
  authorised_sectors: string[];
  valid_from: string | null;
  valid_until: string | null;
  status: 'pending' | 'active' | 'expired' | 'revoked';
  decision_reason: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface AssessorAgencyAssociation {
  id: string;
  assessor_id: string;
  assessment_agency_id: string;
  assessor_reg_ref: string;
  sector_expertise: string[];
  trade_expertise: string[];
  credential_verified: boolean;
  association_status: 'pending' | 'active' | 'suspended' | 'ended';
  verification_notes: string;
  verified_by: string | null;
  verified_at: string | null;
  valid_from: string | null;
  valid_until: string | null;
  created_at: string;
  updated_at: string;
}

export type CertificationProcessingStatus =
  | 'not_eligible'
  | 'awaiting_assessor_sign_off'
  | 'ready_for_submission'
  | 'submitted_to_ab'
  | 'under_ab_review'
  | 'additional_info_requested'
  | 'certification_approved'
  | 'certification_not_approved'
  | 'certificate_issued';

export interface CertificationTrackingRecord {
  id: string;
  candidate_id: string;
  framework_id: string;
  awarding_body_id: string | null;
  assessment_agency_id: string | null;
  assessment_id: string;
  assessor_signed_off: boolean;
  submitted_to_ab_at: string | null;
  external_reference_no: string;
  processing_status: CertificationProcessingStatus;
  ab_decision_received_at: string | null;
  ab_decision_notes: string;
  certificate_reference: string;
  certificate_issue_date: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExperienceRecord {
  id: string;
  user_id: string;
  experience_type:
    | 'employment'
    | 'apprenticeship'
    | 'informal_work'
    | 'self_learning'
    | 'independent_practical_work'
    | 'other';
  job_role: string;
  occupation: string;
  organisation: string;
  location: string;
  start_date: string | null;
  end_date: string | null;
  duration_months: number;
  activities: string;
  original_activities?: string;
  tasks_performed: string;
  tools_used: string;
  techniques_applied: string;
  responsibilities: string;
  description: string;
  status: 'draft' | 'submitted';
  client_operation_id: string | null;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface CompetencyBreakdownItem {
  competency_id: string;
  competency_code: string;
  competency_title: string;
  semantic_similarity: number;
  keyword_boost: number;
  combined_score: number;
  classification: 'potential_match' | 'partial_match' | 'unmatched' | 'requires_human_review' | 'assessor_verified';
  best_skill_name: string;
  related_activity: string;
  matched_keywords: string[];
  explanation: string;
}

export interface QualificationMatch {
  id: string;
  user_id: string;
  framework_id: string;
  framework_version: string;
  engine_version: string;
  embedding_model: string;
  overall_score: number;
  classification: 'potential_match' | 'partial_match' | 'unmatched' | 'requires_human_review' | 'assessor_verified';
  matched_count: number;
  partial_count: number;
  unmatched_count: number;
  competency_breakdown: CompetencyBreakdownItem[];
  explanation: string;
  assessor_review_status: 'pending' | 'accepted' | 'corrected' | 'rejected';
  assessor_notes: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  is_stale: boolean;
  created_at: string;
  updated_at: string;
}

export interface CompetencyGap {
  id: string;
  user_id: string;
  match_id: string | null;
  framework_id: string;
  competency_id: string | null;
  competency_code: string;
  competency_title: string;
  performance_criteria: string[];
  related_experience: string;
  matched_skill_name: string;
  similarity_score: number;
  gap_status: 'partial_match' | 'unmatched' | 'missing_evidence' | 'not_yet_demonstrated' | 'awaiting_human_verification';
  missing_evidence: string;
  demonstration_requirement: string;
  created_at: string;
}

export interface ReferralRecord {
  id: string;
  referral_reference: string;
  candidate_id: string;
  assessment_id: string | null;
  framework_id: string | null;
  awarding_body_id: string | null;
  assessment_agency_id: string | null;
  status:
    | 'draft'
    | 'initiated'
    | 'submitted_to_aa'
    | 'assessment_completed'
    | 'submitted_to_ab'
    | 'ab_under_review'
    | 'certified_by_ab'
    | 'not_certified'
    | 'closed';
  external_update: string;
  next_action: string;
  notes: string;
  referred_by: string | null;
  referral_date: string;
  updated_at: string;
}

export interface CertificateRecord {
  id: string;
  candidate_id: string;
  framework_id: string | null;
  assessment_id: string | null;
  referral_id: string | null;
  awarding_body_id: string | null;
  certificate_number: string;
  issue_date: string | null;
  certification_decision_status: 'pending_ab_decision' | 'approved_by_ab' | 'not_approved' | 'revoked';
  document_availability: 'not_available' | 'uploaded_pdf' | 'official_portal_link' | 'ab_api_pending';
  integration_method: 'verified_upload' | 'official_portal_link' | 'ab_api_future';
  storage_path: string;
  original_filename: string;
  official_portal_url: string;
  source_verification_status: 'unverified' | 'verified_by_admin' | 'flagged';
  verification_method: string;
  verified_by: string | null;
  verified_at: string | null;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface NotificationRecord {
  id: string;
  user_id: string;
  category: 'assessment' | 'referral' | 'certificate' | 'evidence_request' | 'system';
  title: string;
  message: string;
  link_path: string;
  is_read: boolean;
  created_by: string | null;
  created_at: string;
}

export interface AuditLogRecord {
  id: string;
  actor_id: string | null;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  summary: string;
  details: Record<string, unknown>;
  created_at: string;
}

export interface SyncRecordRow {
  id: string;
  user_id: string;
  operation_id: string;
  entity_type: string;
  entity_id: string;
  status: 'synced' | 'conflict' | 'failed';
  local_version: number;
  server_version: number;
  conflict_details: Record<string, unknown>;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface FrameworkVersionRecord {
  id: string;
  framework_id: string;
  version_label: string;
  change_summary: string;
  rubric_snapshot: Record<string, unknown>;
  source_url: string;
  is_current: boolean;
  created_at: string;
}

export interface ExtendedQualificationFramework {
  id: string;
  slug: string;
  title: string;
  trade: string;
  sector?: string;
  occupation?: string;
  is_verified: boolean;
  source_status_label: string;
  source_name: string | null;
  qualification_code: string | null;
  nqr_code?: string | null;
  framework_version: string | null;
  level_label: string | null;
  nsqf_level?: string | null;
  awarding_body_id?: string | null;
  assessment_agency_id?: string | null;
  source_url?: string | null;
  download_date?: string | null;
  effective_date?: string | null;
  verification_status?: string;
  learning_outcomes?: string[];
  assessment_methods?: string[];
  evidence_requirements?: string;
  sop_notes?: string;
  rubric_config?: {
    scale_min?: number;
    scale_max?: number;
    rubric_status?: string;
    levels?: { score: number; level: string }[];
  };
  description: string;
  matching_keywords: string[];
  min_recommended_years: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ExtendedFrameworkCompetency {
  id: string;
  framework_id: string;
  code: string;
  unit_code?: string;
  title: string;
  description: string;
  sort_order: number;
  performance_criteria?: string[];
  structured_questions: { id: string; prompt: string }[];
  practical_checklist: { id: string; label: string; required: boolean }[];
  rubric_guidance: string;
  assessment_method?: string;
  evidence_requirement?: string;
  max_marks?: number;
  weight?: number;
  rubric_levels?: { score: number; level: string }[];
  created_at: string;
}

export interface PerformanceCriterion {
  id: string;
  framework_id: string;
  competency_id: string;
  pc_code: string;
  official_wording: string;
  simplified_explanation: string;
  assessment_method: string;
  evidence_requirement: string;
  requires_direct_observation: boolean;
  max_marks_practical: number;
  max_marks_theory: number;
  source_reference: string;
  framework_version: string;
  is_verified: boolean;
  sort_order: number;
}

export interface AssessmentStrategy {
  id: string;
  framework_id: string;
  framework_version: string;
  scoring_model: 'competency_pc_based' | 'marks_weighted' | 'hybrid_pc_and_marks';
  practical_weight_pct: number | null;
  theory_weight_pct: number | null;
  viva_weight_pct: number | null;
  min_passing_pct: number | null;
  nos_min_passing_pct: number | null;
  mandatory_practical_observation: boolean;
  strategy_notes: string;
  source_url: string;
  source_status: 'official_verified' | 'public_reference_partial' | 'illustrative_demo';
  last_verified_at: string | null;
}

export type PcDecision = 'competent' | 'not_yet_competent' | 'not_assessed';

export interface PcEvaluation {
  id: string;
  assessment_id: string;
  competency_id: string;
  pc_id: string;
  assessor_id: string;
  decision: PcDecision;
  marks_awarded: number | null;
  max_marks: number | null;
  assessment_method: string;
  evidence_reference: string;
  practical_observation: string;
  assessor_remarks: string;
  direct_observation_confirmed: boolean;
  evaluated_at: string;
  updated_at: string;
}

export interface CalibrationCase {
  id: string;
  title: string;
  trade: string;
  framework_id: string | null;
  competency_id: string | null;
  scenario_summary: string;
  sample_evidence: string[];
  pc_items: { code: string; label: string }[];
  reference_decisions: Record<string, PcDecision>;
  is_demo: boolean;
  is_active: boolean;
  created_at: string;
}

export interface CalibrationSubmission {
  id: string;
  case_id: string;
  assessor_id: string;
  pc_decisions: Record<string, PcDecision>;
  numeric_score: number | null;
  remarks: string;
  submitted_at: string;
}

export interface ExtendedProfile {
  id: string;
  email: string;
  full_name: string;
  role: 'candidate' | 'assessor' | 'admin' | 'awarding_body' | 'assessment_agency';
  awarding_body_id?: string | null;
  assessment_agency_id?: string | null;
  assessor_approved: boolean;
  account_status?: 'active' | 'pending_verification' | 'disabled';
  assessor_reg_id?: string;
  assessor_sector?: string;
  assessor_education?: string;
  assessor_technical_qual?: string;
  assessor_experience_years?: number;
  assessor_status?: 'pending' | 'under_review' | 'approved' | 'rejected' | 'suspended' | 'expired';
  phone: string;
  location: string;
  state?: string;
  district?: string;
  education_background?: string;
  occupational_background?: string;
  preferred_language?: string;
  created_at: string;
  updated_at: string;
}
