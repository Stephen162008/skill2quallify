import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Eye, UserCheck, X, FileText } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { AssessmentStatusBadge } from '../../components/StatusBadges';
import { AdminConfirmModal } from './AdminConfirmModal';
import type {
  Assessment,
  AssessorAssignment,
  CandidateProfile,
  ExperienceRecord,
  ExtendedProfile,
} from '../../types/platform';

export type CandidateFilterKey = 'all' | 'unassigned' | 'assigned' | 'submitted';

export function AdminCandidatesTab({
  adminId,
  initialFilter = 'all',
  profiles,
  candidateProfiles,
  experiences,
  assignments,
  assessments,
  onReload,
  onBanner,
}: {
  adminId: string;
  initialFilter?: CandidateFilterKey;
  profiles: ExtendedProfile[];
  candidateProfiles: CandidateProfile[];
  experiences: ExperienceRecord[];
  assignments: AssessorAssignment[];
  assessments: Assessment[];
  onReload: () => Promise<void>;
  onBanner: (b: { type: 'success' | 'error'; text: string } | null) => void;
}) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<CandidateFilterKey>(initialFilter);
  const [detailCandidateId, setDetailCandidateId] = useState<string | null>(null);
  const [selectedAssessorByCand, setSelectedAssessorByCand] = useState<Record<string, string>>({});
  const [pendingReassign, setPendingReassign] = useState<{
    candidate: ExtendedProfile;
    newAssessor: ExtendedProfile;
    previousAssessor: ExtendedProfile | null;
    previousAssignmentId: string | null;
  } | null>(null);
  const [assignReason, setAssignReason] = useState('');
  const [busy, setBusy] = useState(false);

  const candidates = useMemo(() => profiles.filter((p) => p.role === 'candidate'), [profiles]);
  const approvedAssessors = useMemo(
    () =>
      profiles.filter(
        (p) => p.role === 'assessor' && p.assessor_approved && p.account_status !== 'disabled'
      ),
    [profiles]
  );
  const profileMap = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);
  const cpMap = useMemo(
    () => new Map(candidateProfiles.map((cp) => [cp.user_id, cp])),
    [candidateProfiles]
  );

  const getActiveAssignment = (candId: string) =>
    assignments.find((a) => a.candidate_id === candId && a.status === 'active') || null;

  const getCandidateExperiences = (candId: string) =>
    experiences.filter((e) => e.user_id === candId);

  const getLatestAssessment = (candId: string) =>
    assessments.find((a) => a.candidate_id === candId) || null;

  const hasSubmission = (candId: string) => {
    const cp = cpMap.get(candId);
    const exps = getCandidateExperiences(candId);
    return (
      Boolean(cp?.self_declaration_submitted) ||
      exps.some((e) => e.status === 'submitted') ||
      (Array.isArray(cp?.work_history) && cp.work_history.length > 0)
    );
  };

  const filtered = useMemo(() => {
    return candidates.filter((c) => {
      const activeAssign = getActiveAssignment(c.id);
      if (filter === 'unassigned' && activeAssign) return false;
      if (filter === 'assigned' && !activeAssign) return false;
      if (filter === 'submitted' && !hasSubmission(c.id)) return false;

      if (!query.trim()) return true;
      const q = query.toLowerCase();
      const cp = cpMap.get(c.id);
      return (
        (c.full_name || '').toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q) ||
        (cp?.trade || '').toLowerCase().includes(q)
      );
    });
  }, [candidates, filter, query, assignments, candidateProfiles, experiences]);

  const initiateAssignment = (cand: ExtendedProfile) => {
    const targetAssessorId = selectedAssessorByCand[cand.id];
    if (!targetAssessorId) {
      onBanner({ type: 'error', text: 'Select an approved assessor first.' });
      return;
    }
    const newAssessor = profileMap.get(targetAssessorId);
    if (!newAssessor) return;
    const prevAssign = getActiveAssignment(cand.id);
    const prevAssessor = prevAssign ? profileMap.get(prevAssign.assessor_id) || null : null;

    if (prevAssign && prevAssign.assessor_id === newAssessor.id) {
      onBanner({ type: 'error', text: 'This assessor is already assigned to this candidate.' });
      return;
    }

    setAssignReason('');
    setPendingReassign({
      candidate: cand,
      newAssessor,
      previousAssessor: prevAssessor,
      previousAssignmentId: prevAssign?.id || null,
    });
  };

  const confirmAssignment = async () => {
    if (!pendingReassign) return;
    setBusy(true);
    onBanner(null);
    const { candidate, newAssessor, previousAssessor, previousAssignmentId } = pendingReassign;

    try {
      // If reassigning, mark the previous active assignment as 'reassigned' (NEVER alter past assessments!)
      if (previousAssignmentId) {
        const { error: prevErr } = await supabase
          .from('assessor_assignments')
          .update({
            status: 'reassigned',
            notes: assignReason.trim()
              ? `Reassigned: ${assignReason.trim()}`
              : 'Reassigned by admin',
            updated_at: new Date().toISOString(),
          })
          .eq('id', previousAssignmentId);
        if (prevErr) throw prevErr;
      }

      const { error: assignErr } = await supabase.from('assessor_assignments').upsert(
        {
          candidate_id: candidate.id,
          assessor_id: newAssessor.id,
          assigned_by: adminId,
          status: 'active',
          notes: assignReason.trim(),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'candidate_id,assessor_id' }
      );
      if (assignErr) throw assignErr;

      // Record in application audit trail
      await supabase.from('audit_logs').insert({
        actor_id: adminId,
        actor_role: 'admin',
        action: previousAssessor ? 'candidate_reassigned' : 'candidate_assigned',
        entity_type: 'assessor_assignments',
        entity_id: candidate.id,
        summary: previousAssessor
          ? `Reassigned ${candidate.full_name || candidate.email} from ${previousAssessor.full_name || previousAssessor.email} to ${newAssessor.full_name || newAssessor.email}`
          : `Assigned ${candidate.full_name || candidate.email} to ${newAssessor.full_name || newAssessor.email}`,
        details: {
          candidate_id: candidate.id,
          previous_assessor_id: previousAssessor?.id || null,
          new_assessor_id: newAssessor.id,
          reason: assignReason.trim() || null,
        },
      });

      // Notify candidate and new assessor (best-effort)
      await supabase.from('notifications').insert([
        {
          user_id: candidate.id,
          category: 'assessment',
          title: previousAssessor ? 'Assessor assignment updated' : 'Assessor assigned',
          message: `An approved assessor (${newAssessor.full_name || newAssessor.email}) has been assigned to review your experience.`,
          created_by: adminId,
        },
        {
          user_id: newAssessor.id,
          category: 'assessment',
          title: 'New candidate assigned',
          message: `${candidate.full_name || candidate.email} has been assigned to your assessor workspace.`,
          created_by: adminId,
        },
      ]);

      setPendingReassign(null);
      setSelectedAssessorByCand((prev) => ({ ...prev, [candidate.id]: '' }));
      onBanner({
        type: 'success',
        text: previousAssessor
          ? `Reassigned ${candidate.full_name || candidate.email} to ${newAssessor.full_name || newAssessor.email}. Past assessment records were preserved.`
          : `Assigned ${candidate.full_name || candidate.email} to ${newAssessor.full_name || newAssessor.email}.`,
      });
      await onReload();
    } catch (err) {
      onBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update assignment.',
      });
    } finally {
      setBusy(false);
    }
  };

  const detailCandidate = detailCandidateId ? profileMap.get(detailCandidateId) || null : null;
  const detailCp = detailCandidateId ? cpMap.get(detailCandidateId) || null : null;
  const detailExps = detailCandidateId ? getCandidateExperiences(detailCandidateId) : [];
  const detailAssessments = detailCandidateId
    ? assessments.filter((a) => a.candidate_id === detailCandidateId)
    : [];

  return (
    <div className="space-y-4">
      {/* Search & Filter Bar */}
      <div className="bg-white rounded-[12px] border border-[#111827]/10 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', `All (${candidates.length})`],
              ['unassigned', 'Awaiting assignment'],
              ['assigned', 'Assigned'],
              ['submitted', 'Submitted experience'],
            ] as [CandidateFilterKey, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`h-8 px-3 rounded-[8px] text-[12px] font-medium transition-colors ${
                filter === key
                  ? 'bg-[#0B2545] text-white'
                  : 'bg-[#F4F6F9] text-[#475569] hover:text-[#111827]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2"
            strokeWidth={1.5}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, contact, or trade"
            className="w-full h-9 pl-9 pr-3 rounded-[8px] border border-[#111827]/15 text-[13px]"
          />
        </div>
      </div>

      {/* Candidate List */}
      <div className="bg-white rounded-[12px] border border-[#111827]/10 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-[13px] text-[#475569]">
            No candidates match the current filter.
          </div>
        ) : (
          <div className="divide-y divide-[#111827]/10">
            {filtered.map((c) => {
              const cp = cpMap.get(c.id);
              const exps = getCandidateExperiences(c.id);
              const submitted = hasSubmission(c.id);
              const activeAssign = getActiveAssignment(c.id);
              const assignedAssessor = activeAssign ? profileMap.get(activeAssign.assessor_id) : null;
              const latestAssessment = getLatestAssessment(c.id);

              return (
                <div
                  key={c.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-[13px]"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[15px] font-medium text-[#111827]">
                        {c.full_name || 'Unnamed candidate'}
                      </span>
                      <span className="px-2 py-0.5 rounded-[6px] bg-[#EEF3F9] text-[#0B2545] text-[11px] font-medium">
                        {cp?.trade || 'Trade not set'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-[6px] text-[11px] font-medium border ${
                          submitted
                            ? 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]'
                            : 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]'
                        }`}
                      >
                        {submitted
                          ? `Submitted (${exps.length} exp)`
                          : 'Not submitted yet'}
                      </span>
                    </div>

                    <div className="text-[12px] text-[#64748B] flex flex-wrap gap-x-3 gap-y-0.5">
                      {c.email && <span>{c.email}</span>}
                      {c.phone && <span className="font-mono">{c.phone}</span>}
                      {!c.email && !c.phone && <span>No contact details on file</span>}
                    </div>

                    <div className="text-[12px] text-[#475569] flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5">
                      <span>
                        <strong>Assessor:</strong>{' '}
                        {assignedAssessor
                          ? assignedAssessor.full_name || assignedAssessor.email
                          : 'Unassigned'}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <strong>Assessment:</strong>{' '}
                        {latestAssessment ? (
                          <AssessmentStatusBadge status={latestAssessment.status} />
                        ) : (
                          <span className="text-[#64748B]">Not started</span>
                        )}
                      </span>
                    </div>
                  </div>

                  {/* Assign / Reassign + View Details */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      aria-label={`Select assessor for ${c.full_name || c.email}`}
                      value={selectedAssessorByCand[c.id] || ''}
                      onChange={(e) =>
                        setSelectedAssessorByCand((prev) => ({ ...prev, [c.id]: e.target.value }))
                      }
                      className="h-9 px-2.5 rounded-[8px] border border-[#111827]/15 text-[12px] bg-white max-w-[210px]"
                    >
                      <option value="">
                        {assignedAssessor ? 'Reassign assessor...' : 'Assign assessor...'}
                      </option>
                      {approvedAssessors.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.full_name || a.email}
                          {a.assessor_sector ? ` (${a.assessor_sector})` : ''}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      disabled={!selectedAssessorByCand[c.id]}
                      onClick={() => initiateAssignment(c)}
                      className="h-9 px-3 rounded-[8px] bg-[#1D5FA7] hover:bg-[#164A85] disabled:opacity-45 text-white text-[12px] font-medium inline-flex items-center gap-1"
                    >
                      <UserCheck className="w-3.5 h-3.5" strokeWidth={1.5} />
                      <span>{assignedAssessor ? 'Reassign' : 'Assign'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDetailCandidateId(c.id)}
                      className="h-9 px-3 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#F4F6F9] text-[12px] font-medium inline-flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" strokeWidth={1.5} />
                      <span>Details</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Candidate Details Modal */}
      {detailCandidate && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
          onClick={() => setDetailCandidateId(null)}
        >
          <div
            className="bg-white rounded-[12px] border border-[#111827]/10 shadow-xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#111827]/10 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-[16px] font-medium text-[#111827]">
                  {detailCandidate.full_name || 'Unnamed candidate'}
                </h3>
                <div className="text-[12px] text-[#64748B]">
                  {detailCandidate.email || detailCandidate.phone || 'No contact info'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailCandidateId(null)}
                aria-label="Close details"
                className="h-8 w-8 rounded-[6px] inline-flex items-center justify-center hover:bg-[#F4F6F9]"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-[13px]">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-[#F4F6F9] p-3.5 rounded-[8px]">
                <div>
                  <div className="text-[11px] text-[#64748B]">Primary trade</div>
                  <div className="font-medium text-[#111827]">{detailCp?.trade || 'Not set'}</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#64748B]">Experience</div>
                  <div className="font-medium text-[#111827]">
                    {detailCp?.years_experience ?? 0} years
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#64748B]">Location</div>
                  <div className="font-medium text-[#111827]">
                    {[detailCandidate.district, detailCandidate.state, detailCandidate.location]
                      .filter(Boolean)
                      .join(', ') || 'Not provided'}
                  </div>
                </div>
              </div>

              <div>
                <div className="text-[13px] font-medium text-[#111827] mb-2">
                  Submitted Experience Records ({detailExps.length})
                </div>
                {detailExps.length === 0 ? (
                  <p className="text-[12px] text-[#64748B]">
                    No structured experience entries submitted yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {detailExps.map((ex) => (
                      <div
                        key={ex.id}
                        className="p-3 rounded-[8px] border border-[#111827]/10 bg-white space-y-1"
                      >
                        <div className="font-medium text-[#111827]">
                          {ex.job_role}{' '}
                          <span className="text-[11px] font-normal text-[#64748B]">
                            · {ex.duration_months} mo · {ex.organisation || 'Independent'}
                          </span>
                        </div>
                        <p className="text-[12px] text-[#475569]">
                          {ex.activities || ex.tasks_performed}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <div className="text-[13px] font-medium text-[#111827] mb-2">
                  Assessment Records ({detailAssessments.length})
                </div>
                {detailAssessments.length === 0 ? (
                  <p className="text-[12px] text-[#64748B]">No assessment started yet.</p>
                ) : (
                  <div className="space-y-2">
                    {detailAssessments.map((a) => (
                      <div
                        key={a.id}
                        className="p-3 rounded-[8px] border border-[#111827]/10 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2">
                          <AssessmentStatusBadge status={a.status} />
                          <span className="text-[12px] text-[#475569]">
                            {a.signed_off ? 'Signed off by assessor' : 'Not signed off'}
                          </span>
                        </div>
                        <Link
                          to={`/profile/${a.id}`}
                          className="text-[12px] text-[#1D5FA7] font-medium inline-flex items-center gap-1 hover:underline"
                        >
                          <FileText className="w-3.5 h-3.5" strokeWidth={1.5} />
                          <span>View profile</span>
                        </Link>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog for Assignment / Reassignment */}
      <AdminConfirmModal
        open={Boolean(pendingReassign)}
        title={
          pendingReassign?.previousAssessor
            ? 'Confirm assessor reassignment'
            : 'Confirm assessor assignment'
        }
        description={
          pendingReassign?.previousAssessor
            ? `Reassign ${pendingReassign.candidate.full_name || pendingReassign.candidate.email} from ${pendingReassign.previousAssessor.full_name || pendingReassign.previousAssessor.email} to ${pendingReassign.newAssessor.full_name || pendingReassign.newAssessor.email}? Past assessment decisions will not be altered, and this action will be logged in the audit trail.`
            : `Assign ${pendingReassign?.candidate.full_name || pendingReassign?.candidate.email || ''} to approved assessor ${pendingReassign?.newAssessor.full_name || pendingReassign?.newAssessor.email || ''}?`
        }
        confirmLabel={pendingReassign?.previousAssessor ? 'Confirm reassignment' : 'Confirm assignment'}
        tone="primary"
        busy={busy}
        onCancel={() => setPendingReassign(null)}
        onConfirm={confirmAssignment}
      >
        <div>
          <label className="block text-[12px] font-medium text-[#111827] mb-1">
            Reason / note (optional, recorded in audit log)
          </label>
          <input
            type="text"
            value={assignReason}
            onChange={(e) => setAssignReason(e.target.value)}
            placeholder="e.g. Trade expertise match or workload balancing"
            className="w-full h-9 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]"
          />
        </div>
      </AdminConfirmModal>
    </div>
  );
}
