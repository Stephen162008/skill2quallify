export interface User {
  id: number;
  full_name: string;
  email: string;
  mobile: string;
  role: 'candidate' | 'assessor' | 'admin';
  state: string;
  district: string;
  created_at: string;
}

export interface CandidateProfileData {
  education_level: string;
  preferred_sector: string;
  languages: string;
  bio: string;
  updated_at?: string | null;
}

export type ExperienceType =
  | 'employment'
  | 'apprenticeship'
  | 'self_learning'
  | 'independent_practical_work'
  | 'other';

export interface ExperienceRecord {
  id: number;
  user_id: number;
  experience_type: ExperienceType;
  title: string;
  organisation: string;
  occupation: string;
  duration_months: number;
  start_date: string;
  end_date: string;
  activities: string;
  tools_used: string;
  skills_applied: string;
  responsibilities: string;
  ai_stale: number;
  created_at: string;
  updated_at: string;
}

export interface EvidenceFile {
  id: number;
  user_id: number;
  experience_id: number | null;
  experience_title?: string | null;
  original_filename: string;
  mime_type: string;
  file_size: number;
  evidence_type: string;
  description: string;
  verification_status: 'submitted' | 'verified';
  uploaded_at: string;
}

export interface IdentifiedSkill {
  id: number;
  user_id: number;
  experience_id: number | null;
  experience_title?: string | null;
  category_id: number;
  category_name: string;
  skill_name: string;
  description: string;
  related_activity: string;
  reason: string;
  candidate_feedback: '' | 'accurate' | 'needs_correction';
  feedback_note: string;
  model_name: string;
  is_stale: number;
  created_at: string;
}

export interface QualificationMatch {
  qualification_id: number;
  title: string;
  qualification_code: string | null;
  occupation: string;
  nsqf_level: string | null;
  description?: string;
  source_reference?: string;
  verification_status: 'unverified_sample' | 'verified';
  is_sample: boolean;
  match_score: number | null;
  matched_skills: string[];
  related_competencies: string[];
  missing_requirements: string[];
  explanation: string;
  is_stale: boolean;
  computed_at?: string | null;
}

export interface DashboardData {
  user: User;
  profile: CandidateProfileData;
  summary: {
    experience_count: number;
    total_months: number;
    evidence_count: number;
    skills_count: number;
    matches_count: number;
    has_stale_results: boolean;
  };
  progress: {
    profile_completed: boolean;
    experience_added: boolean;
    evidence_uploaded: boolean;
    skills_identified: boolean;
    qualifications_mapped: boolean;
    completed_steps: number;
    total_steps: number;
  };
  category_counts: Record<string, number>;
  experiences: ExperienceRecord[];
  evidence: EvidenceFile[];
  skills: IdentifiedSkill[];
  qualification_matches: QualificationMatch[];
  recent_updates: Array<{ label: string; timestamp: string }>;
}

export const EXPERIENCE_TYPE_LABELS: Record<ExperienceType, string> = {
  employment: 'Employment / Job',
  apprenticeship: 'Apprenticeship',
  self_learning: 'Self-Learning',
  independent_practical_work: 'Independent Practical Work',
  other: 'Other Relevant Experience',
};
