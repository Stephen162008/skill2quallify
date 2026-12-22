import type { AssessmentStatus, EvidenceStage, HumanDecision } from '../types/database';
import {
  ASSESSMENT_STATUS_LABELS,
  EVIDENCE_STAGE_LABELS,
  HUMAN_DECISION_LABELS,
} from '../types/database';

export function AssessmentStatusBadge({ status }: { status: AssessmentStatus }) {
  const styles: Record<AssessmentStatus, string> = {
    not_started: 'bg-[#ECEFF4] text-[#4B5565] border-[#111827]/10',
    in_progress: 'bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]',
    awaiting_review: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
    completed: 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]',
    more_evidence_needed: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
  };

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-[6px] border text-[12px] font-medium whitespace-nowrap ${styles[status]}`}
    >
      {ASSESSMENT_STATUS_LABELS[status]}
    </span>
  );
}

export function EvidenceStageBadge({ stage }: { stage: EvidenceStage }) {
  const styles: Record<EvidenceStage, string> = {
    self_declared: 'bg-[#F5F7FA] text-[#4B5565] border-[#111827]/12',
    evidence_collected: 'bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]',
    assessed_by_human: 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]',
  };

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-[6px] border text-[12px] font-medium whitespace-nowrap ${styles[stage]}`}
    >
      {EVIDENCE_STAGE_LABELS[stage]}
    </span>
  );
}

export function HumanDecisionBadge({ decision }: { decision: HumanDecision | null }) {
  if (!decision) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-[6px] border border-[#111827]/10 bg-[#ECEFF4] text-[#6B7487] text-[12px]">
        Pending human decision
      </span>
    );
  }
  const styles: Record<HumanDecision, string> = {
    competent: 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]',
    not_yet_competent: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
    more_evidence_needed: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-[6px] border text-[12px] font-medium whitespace-nowrap ${styles[decision]}`}
    >
      {HUMAN_DECISION_LABELS[decision]}
    </span>
  );
}

export function FrameworkSourceBadge({
  isVerified,
  label,
}: {
  isVerified: boolean;
  label?: string;
}) {
  return isVerified ? (
    <span className="inline-flex items-center px-2 py-0.5 rounded-[6px] border border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] text-[12px] font-medium">
      {label || 'Verified framework'}
    </span>
  ) : (
    <span className="inline-flex items-center px-2 py-0.5 rounded-[6px] border border-[#FDE68A] bg-[#FFFBEB] text-[#B45309] text-[12px] font-medium">
      {label || 'Illustrative demo criteria'}
    </span>
  );
}

export function SyncStateBadge({
  state,
}: {
  state: 'saved_offline' | 'pending_sync' | 'syncing' | 'synced' | 'sync_failed' | 'conflict';
}) {
  const map = {
    saved_offline: {
      label: 'Saved offline',
      cls: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
    },
    pending_sync: {
      label: 'Pending sync',
      cls: 'bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]',
    },
    syncing: {
      label: 'Syncing',
      cls: 'bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]',
    },
    synced: {
      label: 'Synced',
      cls: 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]',
    },
    sync_failed: {
      label: 'Sync failed',
      cls: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
    },
    conflict: {
      label: 'Conflict — review needed',
      cls: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
    },
  }[state];

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-[6px] border text-[12px] font-medium whitespace-nowrap ${map.cls}`}
    >
      {map.label}
    </span>
  );
}
