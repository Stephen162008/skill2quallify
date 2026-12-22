import Dexie, { type Table } from 'dexie';
import type {
  Assessment,
  AssessmentStatus,
  CandidateProfile,
  CompetencyEvaluation,
  EvidenceStage,
  FrameworkCompetency,
  HumanDecision,
  Profile,
  QualificationFramework,
} from '../types/database';

export type SyncItemStatus = 'pending' | 'syncing' | 'failed' | 'conflict';

export interface CachedAssessorWorkspace {
  key: string; // `${ownerUserId}:${assessmentId}`
  ownerUserId: string;
  assessmentId: string;
  assessment: Assessment;
  candidateProfile: CandidateProfile | null;
  candidateUser: Pick<Profile, 'id' | 'full_name' | 'email' | 'location' | 'phone'> | null;
  framework: QualificationFramework;
  competencies: FrameworkCompetency[];
  evaluations: CompetencyEvaluation[];
  cachedAt: string;
}

export interface LocalEvaluationDraft {
  key: string; // `${ownerUserId}:${assessmentId}:${competencyId}`
  ownerUserId: string;
  assessmentId: string;
  competencyId: string;
  evaluationId: string | null;
  baseVersion: number;
  status: AssessmentStatus;
  evidence_stage: EvidenceStage;
  question_responses: Record<string, string>;
  checklist_results: Record<string, boolean>;
  assessor_observations: string;
  evidence_notes: string;
  human_decision: HumanDecision | null;
  human_score: number | null;
  human_comments: string;
  overrode_ai: boolean;
  override_reason: string;
  updatedAt: string;
  dirty: boolean;
}

export interface SyncQueueItem {
  operationId: string; // UUID for idempotency / duplicate protection
  ownerUserId: string;
  entityType: 'competency_evaluation' | 'assessment_summary';
  assessmentId: string;
  competencyId?: string;
  evaluationId?: string | null;
  expectedVersion: number;
  payload: Record<string, unknown>;
  status: SyncItemStatus;
  errorMessage?: string;
  conflictServerSnapshot?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  retryCount: number;
}

export interface CachedUserSession {
  userId: string;
  profile: Profile;
  cachedAt: string;
}

export interface CandidateOfflineExperienceDraft {
  operationId: string;
  ownerUserId: string;
  experienceId?: string | null;
  expectedVersion: number;
  payload: {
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
    tasks_performed: string;
    tools_used: string;
    techniques_applied: string;
    responsibilities: string;
    description: string;
    status: 'draft' | 'submitted';
  };
  status: SyncItemStatus;
  errorMessage?: string;
  conflictServerSnapshot?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  retryCount: number;
}

export interface OfflineSyncHistoryItem {
  id: string;
  ownerUserId: string;
  operationId: string;
  entityType: string;
  outcome: 'synced' | 'conflict' | 'failed';
  detail: string;
  timestamp: string;
}

class SkillBridgeOfflineDB extends Dexie {
  cachedWorkspaces!: Table<CachedAssessorWorkspace, string>;
  draftEvaluations!: Table<LocalEvaluationDraft, string>;
  syncQueue!: Table<SyncQueueItem, string>;
  cachedSessions!: Table<CachedUserSession, string>;
  candidateExperienceQueue!: Table<CandidateOfflineExperienceDraft, string>;
  syncHistory!: Table<OfflineSyncHistoryItem, string>;

  constructor() {
    super('SkillBridgeOfflineDB_v1');
    this.version(1).stores({
      cachedWorkspaces: 'key, ownerUserId, assessmentId',
      draftEvaluations: 'key, ownerUserId, assessmentId, [ownerUserId+assessmentId]',
      syncQueue: 'operationId, ownerUserId, status, assessmentId, [ownerUserId+status]',
      cachedSessions: 'userId',
    });
    this.version(2).stores({
      cachedWorkspaces: 'key, ownerUserId, assessmentId',
      draftEvaluations: 'key, ownerUserId, assessmentId, [ownerUserId+assessmentId]',
      syncQueue: 'operationId, ownerUserId, status, assessmentId, [ownerUserId+status]',
      cachedSessions: 'userId',
      candidateExperienceQueue: 'operationId, ownerUserId, status',
      syncHistory: 'id, ownerUserId, timestamp',
    });
  }
}

export const offlineDb = new SkillBridgeOfflineDB();

export function makeWorkspaceKey(ownerUserId: string, assessmentId: string) {
  return `${ownerUserId}:${assessmentId}`;
}

export function makeDraftKey(ownerUserId: string, assessmentId: string, competencyId: string) {
  return `${ownerUserId}:${assessmentId}:${competencyId}`;
}

export async function countPendingSyncForUser(ownerUserId: string): Promise<{
  pending: number;
  failed: number;
  conflict: number;
  total: number;
}> {
  const [items, candItems] = await Promise.all([
    offlineDb.syncQueue.where('ownerUserId').equals(ownerUserId).toArray(),
    offlineDb.candidateExperienceQueue.where('ownerUserId').equals(ownerUserId).toArray(),
  ]);
  const all = [...items, ...candItems];
  const pending = all.filter((i) => i.status === 'pending' || i.status === 'syncing').length;
  const failed = all.filter((i) => i.status === 'failed').length;
  const conflict = all.filter((i) => i.status === 'conflict').length;
  return { pending, failed, conflict, total: all.length };
}
