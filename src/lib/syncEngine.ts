import { supabase } from './supabase';
import {
  offlineDb,
  makeDraftKey,
  type LocalEvaluationDraft,
  type SyncQueueItem,
} from './offlineDb';
import type { CompetencyEvaluation } from '../types/database';

export interface SyncRunResult {
  synced: number;
  failed: number;
  conflicts: number;
  skippedOffline: boolean;
}

export function generateOperationId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `op-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Saves an assessor's competency evaluation draft into IndexedDB (scoped to ownerUserId)
 * and queues a deduplicated sync operation.
 */
export async function saveEvaluationLocallyAndQueue(params: {
  ownerUserId: string;
  draft: Omit<LocalEvaluationDraft, 'key' | 'ownerUserId' | 'updatedAt' | 'dirty'>;
}): Promise<{ draft: LocalEvaluationDraft; queueItem: SyncQueueItem }> {
  const now = new Date().toISOString();
  const key = makeDraftKey(params.ownerUserId, params.draft.assessmentId, params.draft.competencyId);

  const draftRecord: LocalEvaluationDraft = {
    ...params.draft,
    key,
    ownerUserId: params.ownerUserId,
    updatedAt: now,
    dirty: true,
  };

  await offlineDb.draftEvaluations.put(draftRecord);

  // Deduplicate: if there is already a pending/failed queue item for this exact (owner, assessment, competency),
  // update its payload in place while keeping its original base expectedVersion (unless it's in conflict).
  const existing = await offlineDb.syncQueue
    .where('ownerUserId')
    .equals(params.ownerUserId)
    .filter(
      (item) =>
        item.entityType === 'competency_evaluation' &&
        item.assessmentId === params.draft.assessmentId &&
        item.competencyId === params.draft.competencyId &&
        (item.status === 'pending' || item.status === 'failed')
    )
    .first();

  const payload = {
    assessment_id: params.draft.assessmentId,
    competency_id: params.draft.competencyId,
    status: params.draft.status,
    evidence_stage: params.draft.evidence_stage,
    question_responses: params.draft.question_responses,
    checklist_results: params.draft.checklist_results,
    assessor_observations: params.draft.assessor_observations,
    evidence_notes: params.draft.evidence_notes,
    human_decision: params.draft.human_decision,
    human_score: params.draft.human_score,
    human_comments: params.draft.human_comments,
    overrode_ai: params.draft.overrode_ai,
    override_reason: params.draft.override_reason,
  };

  if (existing) {
    const updated: SyncQueueItem = {
      ...existing,
      payload,
      status: 'pending',
      errorMessage: undefined,
      updatedAt: now,
    };
    await offlineDb.syncQueue.put(updated);
    return { draft: draftRecord, queueItem: updated };
  }

  const queueItem: SyncQueueItem = {
    operationId: generateOperationId(),
    ownerUserId: params.ownerUserId,
    entityType: 'competency_evaluation',
    assessmentId: params.draft.assessmentId,
    competencyId: params.draft.competencyId,
    evaluationId: params.draft.evaluationId,
    expectedVersion: params.draft.baseVersion,
    payload,
    status: 'pending',
    createdAt: now,
    updatedAt: now,
    retryCount: 0,
  };

  await offlineDb.syncQueue.put(queueItem);
  return { draft: draftRecord, queueItem };
}

/**
 * Synchronizes all pending or failed queue items for the currently signed-in user.
 * - Uses operationId (last_sync_op_id) to prevent duplicate writes on retry.
 * - Uses optimistic concurrency (expectedVersion vs server version) to detect conflicts
 *   and preserve local changes for human review rather than silently overwriting.
 */
export async function syncQueueForUser(ownerUserId: string): Promise<SyncRunResult> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { synced: 0, failed: 0, conflicts: 0, skippedOffline: true };
  }

  const items = await offlineDb.syncQueue
    .where('ownerUserId')
    .equals(ownerUserId)
    .filter((i) => i.status === 'pending' || i.status === 'failed')
    .sortBy('createdAt');

  let synced = 0;
  let failed = 0;
  let conflicts = 0;

  for (const item of items) {
    await offlineDb.syncQueue.update(item.operationId, {
      status: 'syncing',
      updatedAt: new Date().toISOString(),
    });

    try {
      if (item.entityType === 'competency_evaluation' && item.competencyId) {
        // 1. Check current server record for idempotency & version conflict
        const { data: existingRow, error: fetchError } = await supabase
          .from('competency_evaluations')
          .select('*')
          .eq('assessment_id', item.assessmentId)
          .eq('competency_id', item.competencyId)
          .maybeSingle();

        if (fetchError) throw fetchError;

        // Duplicate protection: if this exact operationId was already applied on the server, mark synced!
        if (existingRow && existingRow.last_sync_op_id === item.operationId) {
          await finalizeSyncedEvaluation(ownerUserId, item, existingRow as CompetencyEvaluation);
          synced++;
          continue;
        }

        // Conflict detection: server version moved ahead of the version this offline draft was based on
        if (existingRow && item.expectedVersion > 0 && existingRow.version > item.expectedVersion) {
          await offlineDb.syncQueue.update(item.operationId, {
            status: 'conflict',
            errorMessage: `Server record was updated (v${existingRow.version}) after this local draft (v${item.expectedVersion}). Human review required.`,
            conflictServerSnapshot: existingRow as Record<string, unknown>,
            updatedAt: new Date().toISOString(),
          });
          conflicts++;
          continue;
        }

        if (existingRow) {
          // Conditional update using version check
          const { data: updatedRow, error: updateError } = await supabase
            .from('competency_evaluations')
            .update({
              ...item.payload,
              last_sync_op_id: item.operationId,
            })
            .eq('id', existingRow.id)
            .eq('version', existingRow.version)
            .select('*')
            .maybeSingle();

          if (updateError) throw updateError;
          if (!updatedRow) {
            // Concurrent modification occurred between read and write
            await offlineDb.syncQueue.update(item.operationId, {
              status: 'conflict',
              errorMessage: 'Concurrent modification detected during sync. Human review required.',
              conflictServerSnapshot: existingRow as Record<string, unknown>,
              updatedAt: new Date().toISOString(),
            });
            conflicts++;
            continue;
          }

          await logOfflineSyncAudit(item.assessmentId, updatedRow.id, item.operationId, item.payload);
          await finalizeSyncedEvaluation(ownerUserId, item, updatedRow as CompetencyEvaluation);
          synced++;
        } else {
          // Insert new competency_evaluation row
          const { data: insertedRow, error: insertError } = await supabase
            .from('competency_evaluations')
            .insert({
              ...item.payload,
              last_sync_op_id: item.operationId,
            })
            .select('*')
            .single();

          if (insertError) throw insertError;

          await logOfflineSyncAudit(item.assessmentId, insertedRow.id, item.operationId, item.payload);
          await finalizeSyncedEvaluation(ownerUserId, item, insertedRow as CompetencyEvaluation);
          synced++;
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Network or server error during sync';
      await offlineDb.syncQueue.update(item.operationId, {
        status: 'failed',
        errorMessage: message,
        retryCount: item.retryCount + 1,
        updatedAt: new Date().toISOString(),
      });
      failed++;
    }
  }

  return { synced, failed, conflicts, skippedOffline: false };
}

/**
 * Resolves a sync conflict after human review:
 * - 'keep_local': applies local draft over the current server version and logs a conflict_resolved audit event.
 * - 'keep_server': discards local conflicting draft and adopts the server snapshot.
 */
export async function resolveSyncConflict(
  ownerUserId: string,
  operationId: string,
  resolution: 'keep_local' | 'keep_server'
): Promise<void> {
  const item = await offlineDb.syncQueue.get(operationId);
  if (!item || item.ownerUserId !== ownerUserId || !item.competencyId) return;

  if (resolution === 'keep_server') {
    const draftKey = makeDraftKey(ownerUserId, item.assessmentId, item.competencyId);
    await offlineDb.draftEvaluations.delete(draftKey);
    await offlineDb.syncQueue.delete(operationId);
    return;
  }

  // keep_local: fetch latest server version and explicitly apply local draft
  const { data: currentServer, error: fetchError } = await supabase
    .from('competency_evaluations')
    .select('*')
    .eq('assessment_id', item.assessmentId)
    .eq('competency_id', item.competencyId)
    .maybeSingle();

  if (fetchError) throw fetchError;

  let savedRow: CompetencyEvaluation;
  if (currentServer) {
    const { data, error } = await supabase
      .from('competency_evaluations')
      .update({
        ...item.payload,
        last_sync_op_id: item.operationId,
      })
      .eq('id', currentServer.id)
      .select('*')
      .single();
    if (error) throw error;
    savedRow = data as CompetencyEvaluation;
  } else {
    const { data, error } = await supabase
      .from('competency_evaluations')
      .insert({
        ...item.payload,
        last_sync_op_id: item.operationId,
      })
      .select('*')
      .single();
    if (error) throw error;
    savedRow = data as CompetencyEvaluation;
  }

  await supabase.from('assessment_audit_logs').insert({
    assessment_id: item.assessmentId,
    competency_evaluation_id: savedRow.id,
    actor_id: ownerUserId,
    actor_role: 'assessor',
    event_type: 'conflict_resolved',
    details: {
      resolution: 'keep_local',
      operation_id: item.operationId,
      previous_server_version: currentServer?.version ?? null,
      new_version: savedRow.version,
    },
  });

  await finalizeSyncedEvaluation(ownerUserId, item, savedRow);
}

async function logOfflineSyncAudit(
  assessmentId: string,
  evaluationId: string,
  operationId: string,
  payload: Record<string, unknown>
) {
  const { data: userRes } = await supabase.auth.getUser();
  if (!userRes.user) return;

  await supabase.from('assessment_audit_logs').insert({
    assessment_id: assessmentId,
    competency_evaluation_id: evaluationId,
    actor_id: userRes.user.id,
    actor_role: 'assessor',
    event_type: 'offline_sync_applied',
    details: {
      operation_id: operationId,
      status: payload.status,
      human_decision: payload.human_decision ?? null,
      overrode_ai: payload.overrode_ai ?? false,
    },
  });
}

async function finalizeSyncedEvaluation(
  ownerUserId: string,
  item: SyncQueueItem,
  serverRow: CompetencyEvaluation
) {
  await offlineDb.syncQueue.delete(item.operationId);
  if (item.competencyId) {
    const draftKey = makeDraftKey(ownerUserId, item.assessmentId, item.competencyId);
    const existingDraft = await offlineDb.draftEvaluations.get(draftKey);
    if (existingDraft) {
      await offlineDb.draftEvaluations.put({
        ...existingDraft,
        evaluationId: serverRow.id,
        baseVersion: serverRow.version,
        dirty: false,
        updatedAt: serverRow.updated_at,
      });
    }
  }
}
