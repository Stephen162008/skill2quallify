import { useMemo, useState } from 'react';
import { UserCheck, UserX, XCircle, ShieldPlus, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { AdminConfirmModal } from './AdminConfirmModal';
import type { AssessorAssignment, ExtendedProfile } from '../../types/platform';

export type AssessorFilterKey = 'all' | 'pending' | 'approved' | 'disabled';

export function AdminAssessorsTab({
  adminId,
  initialFilter = 'all',
  profiles,
  assignments,
  onReload,
  onBanner,
}: {
  adminId: string;
  initialFilter?: AssessorFilterKey;
  profiles: ExtendedProfile[];
  assignments: AssessorAssignment[];
  onReload: () => Promise<void>;
  onBanner: (b: { type: 'success' | 'error'; text: string } | null) => void;
}) {
  const [filter, setFilter] = useState<AssessorFilterKey>(initialFilter);
  const [confirmAction, setConfirmAction] = useState<{
    assessor: ExtendedProfile;
    action: 'approve' | 'reject' | 'disable';
  } | null>(null);
  const [actionNote, setActionNote] = useState('');
  const [busy, setBusy] = useState(false);

  // Structured review flow to grant assessor access (replaces one-click Promote)
  const [grantModalOpen, setGrantModalOpen] = useState(false);
  const [grantUserId, setGrantUserId] = useState('');
  const [grantRegId, setGrantRegId] = useState('');
  const [grantSector, setGrantSector] = useState('Electrical / Power');
  const [grantReason, setGrantReason] = useState('');

  const profileMap = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);
  const assessors = useMemo(() => profiles.filter((p) => p.role === 'assessor'), [profiles]);
  const nonAdminCandidates = useMemo(
    () => profiles.filter((p) => p.role === 'candidate' && p.account_status !== 'disabled'),
    [profiles]
  );

  const isPending = (a: ExtendedProfile) =>
    !a.assessor_approved && a.account_status !== 'disabled';
  const isApproved = (a: ExtendedProfile) =>
    a.assessor_approved && a.account_status !== 'disabled';
  const isDisabled = (a: ExtendedProfile) => a.account_status === 'disabled';

  const filtered = useMemo(() => {
    return assessors.filter((a) => {
      if (filter === 'pending') return isPending(a);
      if (filter === 'approved') return isApproved(a);
      if (filter === 'disabled') return isDisabled(a);
      return true;
    });
  }, [assessors, filter]);

  const executeStatusAction = async () => {
    if (!confirmAction) return;
    setBusy(true);
    onBanner(null);
    const { assessor, action } = confirmAction;

    try {
      const updates =
        action === 'approve'
          ? { assessor_approved: true, account_status: 'active' as const }
          : { assessor_approved: false, account_status: 'disabled' as const };

      const { error } = await supabase
        .from('profiles')
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq('id', assessor.id);
      if (error) throw error;

      await supabase.from('audit_logs').insert({
        actor_id: adminId,
        actor_role: 'admin',
        action:
          action === 'approve'
            ? 'assessor_approved'
            : action === 'reject'
            ? 'assessor_rejected'
            : 'assessor_disabled',
        entity_type: 'profiles',
        entity_id: assessor.id,
        summary: `${action === 'approve' ? 'Approved' : action === 'reject' ? 'Rejected' : 'Disabled'} assessor ${assessor.full_name || assessor.email}`,
        details: { note: actionNote.trim() || null },
      });

      await supabase.from('notifications').insert({
        user_id: assessor.id,
        category: 'system',
        title:
          action === 'approve'
            ? 'Assessor account approved'
            : action === 'reject'
            ? 'Assessor registration not approved'
            : 'Assessor access disabled',
        message:
          action === 'approve'
            ? 'Your assessor account has been verified and approved by an administrator.'
            : actionNote.trim() || 'Your assessor access status was updated by an administrator.',
        created_by: adminId,
      });

      setConfirmAction(null);
      setActionNote('');
      onBanner({
        type: 'success',
        text: `Updated ${assessor.full_name || assessor.email} (${action}).`,
      });
      await onReload();
    } catch (err) {
      onBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update assessor status.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleGrantAssessorAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grantUserId || grantRegId.trim().length < 3 || grantReason.trim().length < 5) {
      onBanner({
        type: 'error',
        text: 'Select a user, enter a verified Assessor Registration ID, and provide an approval reason.',
      });
      return;
    }
    const target = profileMap.get(grantUserId);
    if (!target) return;

    setBusy(true);
    onBanner(null);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          role: 'assessor',
          assessor_approved: true,
          account_status: 'active',
          assessor_reg_id: grantRegId.trim(),
          assessor_sector: grantSector.trim(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', target.id);
      if (error) throw error;

      await supabase.from('audit_logs').insert({
        actor_id: adminId,
        actor_role: 'admin',
        action: 'assessor_role_granted_after_review',
        entity_type: 'profiles',
        entity_id: target.id,
        summary: `Granted approved assessor access to ${target.full_name || target.email} (Reg: ${grantRegId.trim()})`,
        details: {
          assessor_reg_id: grantRegId.trim(),
          assessor_sector: grantSector.trim(),
          reason: grantReason.trim(),
        },
      });

      setGrantModalOpen(false);
      setGrantUserId('');
      setGrantRegId('');
      setGrantReason('');
      onBanner({
        type: 'success',
        text: `Approved assessor access granted to ${target.full_name || target.email} and logged.`,
      });
      await onReload();
    } catch (err) {
      onBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to grant assessor access.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Filter Bar + Structured Review Action */}
      <div className="bg-white rounded-[12px] border border-[#111827]/10 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', `All (${assessors.length})`],
              ['pending', `Pending (${assessors.filter(isPending).length})`],
              ['approved', `Approved (${assessors.filter(isApproved).length})`],
              ['disabled', `Disabled (${assessors.filter(isDisabled).length})`],
            ] as [AssessorFilterKey, string][]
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

        <button
          type="button"
          onClick={() => setGrantModalOpen(true)}
          className="h-9 px-3.5 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#F4F6F9] text-[12px] font-medium text-[#0B2545] inline-flex items-center gap-1.5"
        >
          <ShieldPlus className="w-4 h-4 text-[#1D5FA7]" strokeWidth={1.5} />
          <span>Review &amp; approve new assessor</span>
        </button>
      </div>

      {/* Assessors List */}
      <div className="bg-white rounded-[12px] border border-[#111827]/10 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-[13px] text-[#475569]">
            No assessors in this view. New assessors can register via <code className="font-mono">/signup/assessor</code> with their Registration ID.
          </div>
        ) : (
          <div className="divide-y divide-[#111827]/10">
            {filtered.map((a) => {
              const activeAssigned = assignments
                .filter((as) => as.assessor_id === a.id && as.status === 'active')
                .map((as) => profileMap.get(as.candidate_id))
                .filter(Boolean) as ExtendedProfile[];

              const pending = isPending(a);
              const approved = isApproved(a);

              return (
                <div
                  key={a.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-[13px]"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[15px] font-medium text-[#111827]">
                        {a.full_name || 'Unnamed assessor'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-[6px] text-[11px] font-medium border ${
                          approved
                            ? 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]'
                            : pending
                            ? 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]'
                            : 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                        }`}
                      >
                        {approved ? 'Approved' : pending ? 'Pending approval' : 'Disabled'}
                      </span>
                    </div>

                    <div className="text-[12px] text-[#64748B] flex flex-wrap gap-x-3 gap-y-0.5">
                      {a.email && <span>{a.email}</span>}
                      <span>
                        Reg ID:{' '}
                        <strong className="font-mono text-[#111827]">
                          {a.assessor_reg_id || 'Not provided'}
                        </strong>
                      </span>
                      <span>
                        Sector:{' '}
                        <strong className="text-[#111827]">
                          {a.assessor_sector || 'Not specified'}
                        </strong>
                      </span>
                    </div>

                    <div className="text-[12px] text-[#475569] pt-0.5">
                      <strong>Assigned candidates ({activeAssigned.length}):</strong>{' '}
                      {activeAssigned.length === 0
                        ? 'None currently assigned'
                        : activeAssigned.map((c) => c.full_name || c.email).join(', ')}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {pending && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setActionNote('');
                            setConfirmAction({ assessor: a, action: 'approve' });
                          }}
                          className="h-9 px-3.5 rounded-[8px] bg-[#15803D] hover:bg-[#166534] text-white text-[12px] font-medium inline-flex items-center gap-1"
                        >
                          <UserCheck className="w-3.5 h-3.5" strokeWidth={1.5} />
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActionNote('');
                            setConfirmAction({ assessor: a, action: 'reject' });
                          }}
                          className="h-9 px-3 rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] text-[12px] font-medium inline-flex items-center gap-1"
                        >
                          <XCircle className="w-3.5 h-3.5" strokeWidth={1.5} />
                          <span>Reject</span>
                        </button>
                      </>
                    )}

                    {approved && (
                      <button
                        type="button"
                        onClick={() => {
                          setActionNote('');
                          setConfirmAction({ assessor: a, action: 'disable' });
                        }}
                        className="h-9 px-3 rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] text-[12px] font-medium inline-flex items-center gap-1"
                      >
                        <UserX className="w-3.5 h-3.5" strokeWidth={1.5} />
                        <span>Disable Assessor</span>
                      </button>
                    )}

                    {isDisabled(a) && (
                      <button
                        type="button"
                        onClick={() => {
                          setActionNote('');
                          setConfirmAction({ assessor: a, action: 'approve' });
                        }}
                        className="h-9 px-3.5 rounded-[8px] bg-[#15803D] hover:bg-[#166534] text-white text-[12px] font-medium inline-flex items-center gap-1"
                      >
                        <UserCheck className="w-3.5 h-3.5" strokeWidth={1.5} />
                        <span>Re-enable Assessor</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Confirmation Dialog for Approve / Reject / Disable */}
      <AdminConfirmModal
        open={Boolean(confirmAction)}
        title={
          confirmAction?.action === 'approve'
            ? 'Confirm assessor approval'
            : confirmAction?.action === 'reject'
            ? 'Confirm assessor rejection'
            : 'Disable assessor access'
        }
        description={
          confirmAction?.action === 'approve'
            ? `Grant active assessor access to ${confirmAction.assessor.full_name || confirmAction.assessor.email} (Reg ID: ${confirmAction.assessor.assessor_reg_id || 'Not provided'})?`
            : confirmAction?.action === 'reject'
            ? `Reject assessor application for ${confirmAction.assessor.full_name || confirmAction.assessor.email}? Their assessor access will remain blocked.`
            : `Disable assessor access for ${confirmAction?.assessor.full_name || confirmAction?.assessor.email || ''}? They will immediately lose access to restricted assessments (enforced by RLS).`
        }
        confirmLabel={
          confirmAction?.action === 'approve'
            ? 'Approve assessor'
            : confirmAction?.action === 'reject'
            ? 'Reject application'
            : 'Disable assessor'
        }
        tone={confirmAction?.action === 'approve' ? 'success' : 'danger'}
        busy={busy}
        onCancel={() => setConfirmAction(null)}
        onConfirm={executeStatusAction}
      >
        <div>
          <label className="block text-[12px] font-medium text-[#111827] mb-1">
            Admin review note (optional, saved to audit log)
          </label>
          <input
            type="text"
            value={actionNote}
            onChange={(e) => setActionNote(e.target.value)}
            placeholder="e.g. Verified registration ID or reason for disabling"
            className="w-full h-9 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]"
          />
        </div>
      </AdminConfirmModal>

      {/* Structured Review Flow Modal (Replaces One-Click Promote) */}
      {grantModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
          onClick={() => !busy && setGrantModalOpen(false)}
        >
          <form
            onSubmit={handleGrantAssessorAccess}
            className="w-full max-w-md rounded-[12px] bg-white border border-[#111827]/10 shadow-xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-[16px] font-medium text-[#111827]">
                  Review &amp; approve assessor access
                </h3>
                <p className="text-[12px] text-[#475569] mt-0.5">
                  Requires verified assessor registration details and an explicit approval reason. Logged in the audit trail.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setGrantModalOpen(false)}
                className="h-8 w-8 rounded-[6px] inline-flex items-center justify-center hover:bg-[#F4F6F9]"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[12px] font-medium text-[#111827] mb-1">
                  Existing user account *
                </label>
                <select
                  required
                  value={grantUserId}
                  onChange={(e) => setGrantUserId(e.target.value)}
                  className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px] bg-white"
                >
                  <option value="">Select registered account...</option>
                  {nonAdminCandidates.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.full_name || 'Unnamed'} ({u.email || u.phone})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#111827] mb-1">
                  Assessor Registration ID *
                </label>
                <input
                  type="text"
                  required
                  value={grantRegId}
                  onChange={(e) => setGrantRegId(e.target.value)}
                  placeholder="e.g. ASR-EL-2026-02"
                  className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px] font-mono"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#111827] mb-1">
                  Sector / Trade expertise *
                </label>
                <select
                  value={grantSector}
                  onChange={(e) => setGrantSector(e.target.value)}
                  className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px] bg-white"
                >
                  <option value="Electrical / Power">Electrical / Power</option>
                  <option value="Apparel / Tailoring">Apparel / Tailoring</option>
                  <option value="Plumbing / Water Management">Plumbing / Water Management</option>
                  <option value="Automotive">Automotive</option>
                  <option value="Welding / Fabrication">Welding / Fabrication</option>
                  <option value="General Trades">General Trades</option>
                </select>
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#111827] mb-1">
                  Verification &amp; approval reason *
                </label>
                <textarea
                  rows={2}
                  required
                  value={grantReason}
                  onChange={(e) => setGrantReason(e.target.value)}
                  placeholder="Explain how this assessor's identity and credentials were verified"
                  className="w-full p-2.5 rounded-[8px] border border-[#111827]/15 text-[13px]"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-[#111827]/10 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setGrantModalOpen(false)}
                className="h-9 px-3.5 rounded-[8px] border border-[#111827]/15 bg-white text-[13px] font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="h-9 px-4 rounded-[8px] bg-[#15803D] hover:bg-[#166534] disabled:opacity-50 text-white text-[13px] font-medium"
              >
                {busy ? 'Approving...' : 'Confirm & approve assessor'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
