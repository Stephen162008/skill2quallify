export type UserRole =
  | 'candidate'
  | 'assessor'
  | 'admin'
  | 'awarding_body'
  | 'assessment_agency';

export type AccountStatus = 'active' | 'pending_verification' | 'disabled';

export type AssessmentStatus =
  | 'not_started'
  | 'in_progress'
  | 'awaiting_review'
  | 'completed'
  | 'more_evidence_needed';

export type EvidenceStage =
  | 'self_declared'
  | 'evidence_collected'
  | 'assessed_by_human';

export type HumanDecision =
  | 'competent'
  | 'not_yet_competent'
  | 'more_evidence_needed';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  assessor_approved: boolean;
  account_status?: AccountStatus;
  assessor_reg_id?: string;
  assessor_sector?: string;
  phone: string;
  location: string;
  created_at: string;
  updated_at: string;
}

export interface WorkHistoryEntry {
  id: string;
  experience_type?: 'employment' | 'apprenticeship' | 'self_learning' | 'independent_practical_work' | 'other';
  role: string;
  employer_or_context: string;
  location: string;
  duration_months: number;
  tasks_performed: string;
  tools_used?: string;
  skills_applied?: string;
}

export interface CandidateIdentifiedSkill {
  id: string;
  user_id: string;
  category: string;
  skill_name: string;
  description: string;
  related_activity: string;
  source_excerpt?: string;
  reason: string;
  candidate_feedback: '' | 'accurate' | 'needs_correction';
  candidate_feedback_comment?: string;
  assessor_review_status?: string;
  model_name: string;
  is_stale: boolean;
  created_at: string;
}

export interface CandidateEvidenceFile {
  id: string;
  user_id: string;
  experience_entry_id: string;
  storage_path: string;
  original_filename: string;
  mime_type: string;
  file_size: number;
  evidence_type: string;
  description: string;
  verification_status: 'submitted' | 'verified';
  uploaded_at: string;
}

export interface CandidateProfile {
  id: string;
  user_id: string;
  trade: string;
  years_experience: number;
  work_history: WorkHistoryEntry[];
  claimed_skills: string[];
  previous_training: string;
  self_declaration_notes: string;
  self_declaration_submitted: boolean;
  self_declaration_submitted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface QualificationFramework {
  id: string;
  slug: string;
  title: string;
  trade: string;
  is_verified: boolean;
  source_status_label: string;
  source_name: string | null;
  qualification_code: string | null;
  framework_version: string | null;
  level_label: string | null;
  description: string;
  matching_keywords: string[];
  min_recommended_years: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface StructuredQuestion {
  id: string;
  prompt: string;
}

export interface PracticalChecklistItem {
  id: string;
  label: string;
  required: boolean;
}

export interface FrameworkCompetency {
  id: string;
  framework_id: string;
  code: string;
  title: string;
  description: string;
  sort_order: number;
  structured_questions: StructuredQuestion[];
  practical_checklist: PracticalChecklistItem[];
  rubric_guidance: string;
  created_at: string;
}

export interface AssessorAssignment {
  id: string;
  candidate_id: string;
  assessor_id: string;
  assigned_by: string | null;
  status: 'active' | 'completed' | 'reassigned';
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface EvidenceFileMeta {
  path: string;
  name: string;
  size: number;
  mimeType: string;
  uploadedAt: string;
}

export interface AIFeedback {
  summary: string;
  criteria_supported: string[];
  missing_evidence: string[];
  suggested_status: 'competent' | 'not_yet_competent' | 'more_evidence_needed';
  reasoning: string;
  evidence_references: string[];
  model?: string;
  provider?: string;
  generated_at?: string;
}

export interface Assessment {
  id: string;
  candidate_id: string;
  assessor_id: string;
  framework_id: string;
  suggested_framework_id: string | null;
  framework_selection_reason: string;
  status: AssessmentStatus;
  overall_recommendation: string;
  assessor_summary_comments: string;
  areas_for_further_training: string[];
  signed_off: boolean;
  signed_off_at: string | null;
  signed_off_by: string | null;
  visible_to_candidate: boolean;
  version: number;
  client_operation_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface CompetencyEvaluation {
  id: string;
  assessment_id: string;
  competency_id: string;
  status: AssessmentStatus;
  evidence_stage: EvidenceStage;
  question_responses: Record<string, string>;
  checklist_results: Record<string, boolean>;
  assessor_observations: string;
  evidence_notes: string;
  evidence_files: EvidenceFileMeta[];
  ai_feedback: AIFeedback | null;
  ai_requested_at: string | null;
  human_decision: HumanDecision | null;
  human_score: number | null;
  human_comments: string;
  overrode_ai: boolean;
  override_reason: string;
  version: number;
  last_sync_op_id: string | null;
  updated_at: string;
}

export interface AssessmentAuditLog {
  id: string;
  assessment_id: string;
  competency_evaluation_id: string | null;
  actor_id: string;
  actor_role: string;
  event_type:
    | 'framework_changed'
    | 'ai_feedback_generated'
    | 'ai_overridden'
    | 'human_decision_recorded'
    | 'assessment_signed_off'
    | 'offline_sync_applied'
    | 'conflict_resolved';
  details: Record<string, unknown>;
  created_at: string;
}

export const ASSESSMENT_STATUS_LABELS: Record<AssessmentStatus, string> = {
  not_started: 'Not started',
  in_progress: 'In progress',
  awaiting_review: 'Awaiting review',
  completed: 'Completed',
  more_evidence_needed: 'More evidence needed',
};

export const EVIDENCE_STAGE_LABELS: Record<EvidenceStage, string> = {
  self_declared: 'Self-declared',
  evidence_collected: 'Evidence collected',
  assessed_by_human: 'Assessed by a human',
};

export const HUMAN_DECISION_LABELS: Record<HumanDecision, string> = {
  competent: 'Competent (recommended)',
  not_yet_competent: 'Not yet competent',
  more_evidence_needed: 'More evidence needed',
};
