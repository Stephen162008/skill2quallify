import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  UserCheck,
  UserX,
  Plus,
  CheckCircle2,
  AlertCircle,
  FileText,
} from 'lucide-react';
import { AppLayout } from '../components/Layout';
import {
  AssessmentStatusBadge,
  FrameworkSourceBadge,
} from '../components/StatusBadges';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import type {
  Assessment,
  AssessorAssignment,
  Profile,
  QualificationFramework,
} from '../types/database';

export function AdminDashboard() {
  const { user } = useAuth();

  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [assignments, setAssignments] = useState<AssessorAssignment[]>([]);
  const [frameworks, setFrameworks] = useState<QualificationFramework[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Assignment form
  const [selectedCandidateId, setSelectedCandidateId] = useState('');
  const [selectedAssessorId, setSelectedAssessorId] = useState('');

  // New framework form
  const [newFwTitle, setNewFwTitle] = useState('');
  const [newFwTrade, setNewFwTrade] = useState('Electrician');
  const [newFwKeywords, setNewFwKeywords] = useState('');
  const [newFwVerified, setNewFwVerified] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [
        { data: profs },
        { data: assigns },
        { data: fws },
        { data: assess },
      ] = await Promise.all([
        supabase.from('profiles').select('*').order('created_at', { ascending: false }),
        supabase.from('assessor_assignments').select('*').order('created_at', { ascending: false }),
        supabase.from('qualification_frameworks').select('*').order('created_at', { ascending: false }),
        supabase.from('assessments').select('*').order('updated_at', { ascending: false }),
      ]);

      setProfiles((profs || []) as Profile[]);
      setAssignments((assigns || []) as AssessorAssignment[]);
      setFrameworks((fws || []) as QualificationFramework[]);
      setAssessments((assess || []) as Assessment[]);
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load admin data.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const candidates = profiles.filter((p) => p.role === 'candidate');
  const assessors = profiles.filter((p) => p.role === 'assessor');
  const approvedAssessors = assessors.filter((a) => a.assessor_approved);
  const profileMap = new Map(profiles.map((p) => [p.id, p]));

  const handleUpdateUserRole = async (
    target: Profile,
    role: 'candidate' | 'assessor',
    assessorApproved: boolean
  ) => {
    setBanner(null);
    const { error } = await supabase
      .from('profiles')
      .update({ role, assessor_approved: assessorApproved })
      .eq('id', target.id);

    if (error) {
      setBanner({ type: 'error', text: error.message });
    } else {
      setBanner({
        type: 'success',
        text: `Updated ${target.full_name || target.email} (${role}${
          role === 'assessor' ? (assessorApproved ? ', approved' : ', disabled') : ''
        }).`,
      });
      await loadAll();
    }
  };

  const handleAssignCandidate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCandidateId || !selectedAssessorId || !user) return;
    setBanner(null);

    const { error } = await supabase.from('assessor_assignments').upsert(
      {
        candidate_id: selectedCandidateId,
        assessor_id: selectedAssessorId,
        assigned_by: user.id,
        status: 'active',
      },
      { onConflict: 'candidate_id,assessor_id' }
    );

    if (error) {
      setBanner({ type: 'error', text: error.message });
    } else {
      setBanner({ type: 'success', text: 'Candidate assigned to approved assessor.' });
      setSelectedCandidateId('');
      setSelectedAssessorId('');
      await loadAll();
    }
  };

  const handleToggleFramework = async (fw: QualificationFramework) => {
    const { error } = await supabase
      .from('qualification_frameworks')
      .update({ is_active: !fw.is_active })
      .eq('id', fw.id);
    if (error) setBanner({ type: 'error', text: error.message });
    else await loadAll();
  };

  const handleCreateFramework = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFwTitle.trim()) return;
    setBanner(null);

    const slug = `${newFwTrade.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`;
    const keywords = newFwKeywords
      .split(',')
      .map((k) => k.trim().toLowerCase())
      .filter(Boolean);

    const { error } = await supabase.from('qualification_frameworks').insert({
      slug,
      title: newFwTitle.trim(),
      trade: newFwTrade.trim(),
      is_verified: newFwVerified,
      source_status_label: newFwVerified ? 'Verified framework' : 'Illustrative demo criteria',
      matching_keywords: keywords,
      is_active: true,
    });

    if (error) {
      setBanner({ type: 'error', text: error.message });
    } else {
      setNewFwTitle('');
      setNewFwKeywords('');
      setBanner({ type: 'success', text: 'Framework added.' });
      await loadAll();
    }
  };

  return (
    <AppLayout
      title="Administration"
      subtitle="Approve assessor accounts, assign candidates to assessors, and manage illustrative or verified qualification frameworks."
    >
      {loading ? (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 text-[14px] text-[#4B5565]">
          Loading administrative controls...
        </div>
      ) : (
        <div className="space-y-6">
          {banner && (
            <div
              className={`p-3.5 rounded-[10px] border text-[13px] flex items-center gap-2 ${
                banner.type === 'success'
                  ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                  : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
              }`}
            >
              {banner.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.5} />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
              )}
              <span>{banner.text}</span>
            </div>
          )}

          {/* Compact overview stats (numbers only) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-[12px] border border-[#111827]/10 p-4">
              <div className="text-[12px] text-[#6B7487]">Candidates</div>
              <div className="text-[28px] font-medium text-[#111827] tabular-nums mt-1">
                {candidates.length}
              </div>
            </div>
            <div className="bg-white rounded-[12px] border border-[#111827]/10 p-4">
              <div className="text-[12px] text-[#6B7487]">Approved assessors</div>
              <div className="text-[28px] font-medium text-[#111827] tabular-nums mt-1">
                {approvedAssessors.length}
              </div>
            </div>
            <div className="bg-white rounded-[12px] border border-[#111827]/10 p-4">
              <div className="text-[12px] text-[#6B7487]">Active assignments</div>
              <div className="text-[28px] font-medium text-[#111827] tabular-nums mt-1">
                {assignments.filter((a) => a.status === 'active').length}
              </div>
            </div>
            <div className="bg-white rounded-[12px] border border-[#111827]/10 p-4">
              <div className="text-[12px] text-[#6B7487]">Signed-off profiles</div>
              <div className="text-[28px] font-medium text-[#111827] tabular-nums mt-1">
                {assessments.filter((a) => a.signed_off).length}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Accounts & Assessor Approval */}
            <section className="lg:col-span-7 bg-white rounded-[12px] border border-[#111827]/10 overflow-hidden">
              <div className="px-5 py-4 border-b border-[#111827]/10">
                <h2 className="text-[16px] font-medium text-[#111827]">
                  User accounts and assessor approvals
                </h2>
                <p className="text-[13px] text-[#4B5565]">
                  Promote registered users to assessor and enable or disable their access.
                </p>
              </div>
              <div className="divide-y divide-[#111827]/10">
                {profiles.map((p) => (
                  <div
                    key={p.id}
                    className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-[14px] font-medium text-[#111827]">
                        {p.full_name || 'Unnamed user'}
                      </div>
                      <div className="text-[12px] text-[#6B7487]">
                        {p.email} · <span className="capitalize text-[#111827]">{p.role}</span>
                        {p.role === 'assessor' && (
                          <span>
                            {' '}·{' '}
                            {p.assessor_approved && p.account_status === 'active'
                              ? 'Active (Approved)'
                              : p.account_status === 'pending_verification'
                              ? 'Pending verification'
                              : 'Disabled'}
                          </span>
                        )}
                      </div>
                      {p.role === 'assessor' && (p.assessor_reg_id || p.assessor_sector) && (
                        <div className="text-[12px] text-[#4B5565] mt-0.5 font-mono">
                          {p.assessor_reg_id ? `Reg ID: ${p.assessor_reg_id}` : ''}
                          {p.assessor_reg_id && p.assessor_sector ? ' · ' : ''}
                          {p.assessor_sector || ''}
                        </div>
                      )}
                    </div>

                    {p.role !== 'admin' && (
                      <div className="flex items-center gap-2">
                        {p.role === 'candidate' ? (
                          <button
                            type="button"
                            onClick={() => handleUpdateUserRole(p, 'assessor', true)}
                            className="h-8 px-3 rounded-[6px] border border-[#111827]/15 bg-white hover:bg-[#ECEFF4] text-[12px] font-medium inline-flex items-center gap-1.5"
                          >
                            <UserCheck className="w-3.5 h-3.5 text-[#15803D]" strokeWidth={1.5} />
                            <span>Promote to approved assessor</span>
                          </button>
                        ) : p.assessor_approved ? (
                          <button
                            type="button"
                            onClick={() => handleUpdateUserRole(p, 'assessor', false)}
                            className="h-8 px-3 rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] text-[12px] font-medium inline-flex items-center gap-1.5"
                          >
                            <UserX className="w-3.5 h-3.5" strokeWidth={1.5} />
                            <span>Disable assessor</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleUpdateUserRole(p, 'assessor', true)}
                            className="h-8 px-3 rounded-[6px] bg-[#1E40AF] text-white text-[12px] font-medium inline-flex items-center gap-1.5"
                          >
                            <UserCheck className="w-3.5 h-3.5" strokeWidth={1.5} />
                            <span>Approve assessor</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>

            {/* Assign Candidates to Assessors */}
            <section className="lg:col-span-5 bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-4">
              <div>
                <h2 className="text-[16px] font-medium text-[#111827]">
                  Assign candidate to assessor
                </h2>
                <p className="text-[13px] text-[#4B5565]">
                  Assessors can only access candidates explicitly assigned here (enforced by RLS).
                </p>
              </div>

              <form onSubmit={handleAssignCandidate} className="space-y-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#111827] mb-1">
                    Candidate
                  </label>
                  <select
                    required
                    value={selectedCandidateId}
                    onChange={(e) => setSelectedCandidateId(e.target.value)}
                    className="w-full h-9 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[13px]"
                  >
                    <option value="">Select candidate...</option>
                    {candidates.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.full_name || c.email} ({c.email})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[#111827] mb-1">
                    Approved assessor
                  </label>
                  <select
                    required
                    value={selectedAssessorId}
                    onChange={(e) => setSelectedAssessorId(e.target.value)}
                    className="w-full h-9 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[13px]"
                  >
                    <option value="">Select assessor...</option>
                    {approvedAssessors.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.full_name || a.email}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  className="w-full h-9 rounded-[8px] bg-[#1E40AF] hover:bg-[#1E3A8A] text-white text-[13px] font-medium"
                >
                  Create assignment
                </button>
              </form>

              <div className="pt-3 border-t border-[#111827]/10 space-y-2">
                <div className="text-[12px] font-medium text-[#6B7487]">Current assignments</div>
                {assignments.length === 0 ? (
                  <div className="text-[13px] text-[#6B7487]">No assignments yet.</div>
                ) : (
                  assignments.map((a) => (
                    <div
                      key={a.id}
                      className="p-2.5 rounded-[8px] bg-[#F5F7FA] border border-[#111827]/10 text-[12px] flex items-center justify-between gap-2"
                    >
                      <span>
                        <strong className="font-medium text-[#111827]">
                          {profileMap.get(a.candidate_id)?.full_name || 'Candidate'}
                        </strong>{' '}
                        → {profileMap.get(a.assessor_id)?.full_name || 'Assessor'}
                      </span>
                      <span className="font-mono text-[#6B7487]">{a.status}</span>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>

          {/* Qualification Frameworks */}
          <section className="bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-4">
            <div>
              <h2 className="text-[16px] font-medium text-[#111827]">
                Qualification frameworks
              </h2>
              <p className="text-[13px] text-[#4B5565]">
                Demo criteria are clearly marked as illustrative. Verified frameworks can be configured when official sources are available.
              </p>
            </div>

            <div className="divide-y divide-[#111827]/10 border border-[#111827]/10 rounded-[10px]">
              {frameworks.map((fw) => (
                <div
                  key={fw.id}
                  className="p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[14px] font-medium text-[#111827]">{fw.title}</span>
                      <FrameworkSourceBadge
                        isVerified={fw.is_verified}
                        label={fw.source_status_label}
                      />
                    </div>
                    <div className="text-[12px] text-[#6B7487] mt-0.5">
                      Trade: {fw.trade} · Keywords: {(fw.matching_keywords || []).slice(0, 6).join(', ')}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleFramework(fw)}
                    className="h-8 px-3 rounded-[6px] border border-[#111827]/15 bg-white hover:bg-[#ECEFF4] text-[12px] font-medium"
                  >
                    {fw.is_active ? 'Active (Disable)' : 'Inactive (Enable)'}
                  </button>
                </div>
              ))}
            </div>

            <form
              onSubmit={handleCreateFramework}
              className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 items-end"
            >
              <div className="md:col-span-4">
                <label className="block text-[12px] font-medium text-[#111827] mb-1">
                  New framework title
                </label>
                <input
                  type="text"
                  value={newFwTitle}
                  onChange={(e) => setNewFwTitle(e.target.value)}
                  placeholder="e.g. Solar PV Technician (Illustrative)"
                  className="w-full h-9 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[12px] font-medium text-[#111827] mb-1">Trade</label>
                <input
                  type="text"
                  value={newFwTrade}
                  onChange={(e) => setNewFwTrade(e.target.value)}
                  className="w-full h-9 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]"
                />
              </div>
              <div className="md:col-span-4">
                <label className="block text-[12px] font-medium text-[#111827] mb-1">
                  Matching keywords (comma-separated)
                </label>
                <input
                  type="text"
                  value={newFwKeywords}
                  onChange={(e) => setNewFwKeywords(e.target.value)}
                  placeholder="solar, inverter, panel, dc wiring"
                  className="w-full h-9 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]"
                />
              </div>
              <div className="md:col-span-2 flex items-center gap-2">
                <button
                  type="submit"
                  className="w-full h-9 px-3 rounded-[8px] bg-[#111827] hover:bg-[#1F2937] text-white text-[13px] font-medium inline-flex items-center justify-center gap-1"
                >
                  <Plus className="w-4 h-4" strokeWidth={1.5} />
                  <span>Add</span>
                </button>
              </div>
            </form>
          </section>

          {/* Assessment Status Overview */}
          <section className="bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-3">
            <h2 className="text-[16px] font-medium text-[#111827]">
              Assessment status overview ({assessments.length})
            </h2>
            {assessments.length === 0 ? (
              <div className="text-[13px] text-[#6B7487]">No assessments recorded yet.</div>
            ) : (
              <div className="divide-y divide-[#111827]/10 border border-[#111827]/10 rounded-[10px]">
                {assessments.map((a) => (
                  <div
                    key={a.id}
                    className="p-3.5 flex flex-wrap items-center justify-between gap-3 text-[13px]"
                  >
                    <div>
                      <span className="font-medium text-[#111827]">
                        {profileMap.get(a.candidate_id)?.full_name || 'Candidate'}
                      </span>
                      <span className="text-[#6B7487]">
                        {' '}· Assessor: {profileMap.get(a.assessor_id)?.full_name || 'Assessor'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <AssessmentStatusBadge status={a.status} />
                      <Link
                        to={`/profile/${a.id}`}
                        className="text-[#1E40AF] hover:underline inline-flex items-center gap-1 text-[12px] font-medium"
                      >
                        <FileText className="w-3.5 h-3.5" strokeWidth={1.5} />
                        <span>View profile</span>
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </AppLayout>
  );
}
