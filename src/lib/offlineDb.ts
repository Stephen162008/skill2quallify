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

class SkillBridgeOfflineDB extends Dexie {
  cachedWorkspaces!: Table<CachedAssessorWorkspace, string>;
  draftEvaluations!: Table<LocalEvaluationDraft, string>;
  syncQueue!: Table<SyncQueueItem, string>;
  cachedSessions!: Table<CachedUserSession, string>;

  constructor() {
    super('SkillBridgeOfflineDB_v1');
    this.version(1).stores({
      cachedWorkspaces: 'key, ownerUserId, assessmentId',
      draftEvaluations: 'key, ownerUserId, assessmentId, [ownerUserId+assessmentId]',
      syncQueue: 'operationId, ownerUserId, status, assessmentId, [ownerUserId+status]',
      cachedSessions: 'userId',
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
  const items = await offlineDb.syncQueue.where('ownerUserId').equals(ownerUserId).toArray();
  const pending = items.filter((i) => i.status === 'pending' || i.status === 'syncing').length;
  const failed = items.filter((i) => i.status === 'failed').length;
  const conflict = items.filter((i) => i.status === 'conflict').length;
  return { pending, failed, conflict, total: items.length };
}
