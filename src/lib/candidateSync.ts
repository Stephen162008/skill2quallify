import {
  offlineDb,
  type CandidateOfflineExperienceDraft,
  type OfflineSyncHistoryItem,
} from './offlineDb';
import { generateOperationId } from './syncEngine';
import { syncOfflineExperienceToBackend } from '../services/api';

export async function queueCandidateExperienceOffline(params: {
  ownerUserId: string;
  experienceId?: string | null;
  expectedVersion?: number;
  payload: CandidateOfflineExperienceDraft['payload'];
}): Promise<CandidateOfflineExperienceDraft> {
  const now = new Date().toISOString();
  const item: CandidateOfflineExperienceDraft = {
    operationId: generateOperationId(),
    ownerUserId: params.ownerUserId,
    experienceId: params.experienceId || null,
    expectedVersion: params.expectedVersion || 0,
    payload: params.payload,
    status: 'pending',
    createdAt: now,
    updatedAt: now,
    retryCount: 0,
  };
  await offlineDb.candidateExperienceQueue.put(item);
  return item;
}

export async function syncCandidateExperienceQueue(ownerUserId: string): Promise<{
  synced: number;
  conflicts: number;
  failed: number;
}> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { synced: 0, conflicts: 0, failed: 0 };
  }

  const items = await offlineDb.candidateExperienceQueue
    .where('ownerUserId')
    .equals(ownerUserId)
    .filter((i) => i.status === 'pending' || i.status === 'failed')
    .toArray();

  let synced = 0;
  let conflicts = 0;
  let failed = 0;

  for (const item of items) {
    await offlineDb.candidateExperienceQueue.update(item.operationId, {
      status: 'syncing',
      updatedAt: new Date().toISOString(),
    });
    try {
      const res = await syncOfflineExperienceToBackend({
        operation_id: item.operationId,
        experience_id: item.experienceId,
        expected_version: item.expectedVersion,
        ...item.payload,
      });

      const now = new Date().toISOString();
      if (res.status === 'conflict') {
        await offlineDb.candidateExperienceQueue.update(item.operationId, {
          status: 'conflict',
          errorMessage: `Server version (v${res.server_version}) changed after this offline draft was created.`,
          conflictServerSnapshot: res.server_snapshot,
          updatedAt: now,
        });
        await logSyncHistory(ownerUserId, item.operationId, 'experience', 'conflict', 'Version conflict detected — review required.');
        conflicts++;
      } else {
        await offlineDb.candidateExperienceQueue.delete(item.operationId);
        await logSyncHistory(ownerUserId, item.operationId, 'experience', 'synced', `Synced experience "${item.payload.job_role}".`);
        synced++;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sync failed';
      await offlineDb.candidateExperienceQueue.update(item.operationId, {
        status: 'failed',
        errorMessage: msg,
        retryCount: item.retryCount + 1,
        updatedAt: new Date().toISOString(),
      });
      await logSyncHistory(ownerUserId, item.operationId, 'experience', 'failed', msg);
      failed++;
    }
  }

  return { synced, conflicts, failed };
}

export async function resolveCandidateExperienceConflict(
  ownerUserId: string,
  operationId: string,
  choice: 'keep_local' | 'discard_local'
): Promise<void> {
  const item = await offlineDb.candidateExperienceQueue.get(operationId);
  if (!item || item.ownerUserId !== ownerUserId) return;
  if (choice === 'discard_local') {
    await offlineDb.candidateExperienceQueue.delete(operationId);
    await logSyncHistory(ownerUserId, operationId, 'experience', 'synced', 'Conflict resolved by keeping server version.');
    return;
  }
  // Force push with expected_version: 0 and fresh operation_id
  await syncOfflineExperienceToBackend({
    operation_id: generateOperationId(),
    experience_id: item.experienceId,
    expected_version: 0,
    ...item.payload,
  });
  await offlineDb.candidateExperienceQueue.delete(operationId);
  await logSyncHistory(ownerUserId, operationId, 'experience', 'synced', 'Conflict resolved by applying local draft.');
}

async function logSyncHistory(
  ownerUserId: string,
  operationId: string,
  entityType: string,
  outcome: 'synced' | 'conflict' | 'failed',
  detail: string
) {
  const rec: OfflineSyncHistoryItem = {
    id: generateOperationId(),
    ownerUserId,
    operationId,
    entityType,
    outcome,
    detail,
    timestamp: new Date().toISOString(),
  };
  await offlineDb.syncHistory.put(rec);
}
