import React, { useState } from 'react';
import { Search, UserCheck, UserX, Plus, Trash2, Building2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import type {
  AssessmentAgency,
  AssessorAssignment,
  AwardingBody,
  ExtendedProfile,
} from '../../types/platform';

export function AdminUsersSection({
  adminId,
  mode,
  profiles,
  assignments,
  onReload,
  onBanner,
}: {
  adminId: string;
  mode: 'users' | 'candidates' | 'assessors';
  profiles: ExtendedProfile[];
  assignments: AssessorAssignment[];
  onReload: () => Promise<void>;
  onBanner: (b: { type: 'success' | 'error'; text: string } | null) => void;
}) {
  const [query, setQuery] = useState('');
  const [candId, setCandId] = useState('');
  const [assessorId, setAssessorId] = useState('');

  const candidates = profiles.filter((p) => p.role === 'candidate');
  const assessors = profiles.filter((p) => p.role === 'assessor');
  const approvedAssessors = assessors.filter((a) => a.assessor_approved && a.account_status !== 'disabled');

  const baseList =
    mode === 'candidates' ? candidates : mode === 'assessors' ? assessors : profiles;

  const filtered = baseList.filter((p) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      (p.full_name || '').toLowerCase().includes(q) ||
      p.email.toLowerCase().includes(q) ||
      p.role.toLowerCase().includes(q)
    );
  });

  const handleUpdateUser = async (
    target: ExtendedProfile,
    updates: Partial<ExtendedProfile>,
    summary: string
  ) => {
    const { error } = await supabase.from('profiles').update(updates).eq('id', target.id);
    if (error) {
      onBanner({ type: 'error', text: error.message });
      return;
    }
    await supabase.from('audit_logs').insert({
      actor_id: adminId,
      actor_role: 'admin',
      action: 'user_account_updated',
      entity_type: 'profiles',
      entity_id: target.id,
      summary,
    });
    onBanner({ type: 'success', text: summary });
    await onReload();
  };

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!candId || !assessorId) return;
    const { error } = await supabase.from('assessor_assignments').upsert(
      {
        candidate_id: candId,
        assessor_id: assessorId,
        assigned_by: adminId,
        status: 'active',
      },
      { onConflict: 'candidate_id,assessor_id' }
    );
    if (error) {
      onBanner({ type: 'error', text: error.message });
      return;
    }
    await supabase.from('notifications').insert([
      {
        user_id: candId,
        category: 'assessment',
        title: 'Authorised assessor assigned',
        message: 'A Platform Administrator has assigned an approved assessor to review your experience and evidence.',
        created_by: adminId,
      },
      {
        user_id: assessorId,
        category: 'assessment',
        title: 'New candidate assigned',
        message: 'A new candidate has been assigned to your assessor workspace.',
        created_by: adminId,
      },
    ]);
    await supabase.from('audit_logs').insert({
      actor_id: adminId,
      actor_role: 'admin',
      action: 'assessor_assigned',
      entity_type: 'assessor_assignments',
      entity_id: candId,
      summary: `Assigned candidate ${candId} to assessor ${assessorId}`,
    });
    setCandId('');
    setAssessorId('');
    onBanner({ type: 'success', text: 'Candidate assigned to approved assessor and both notified.' });
    await onReload();
  };

  return (
    <div className="space-y-6">
      {mode === 'assessors' && (
        <form onSubmit={handleAssign} className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-3">
          <div className="text-[15px] font-medium text-[#111827]">Assign Candidate to Approved Assessor</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select value={candId} onChange={(e) => setCandId(e.target.value)} className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px] bg-white">
              <option value="">Select candidate...</option>
              {candidates.map((c) => <option key={c.id} value={c.id}>{c.full_name || c.email}</option>)}
            </select>
            <select value={assessorId} onChange={(e) => setAssessorId(e.target.value)} className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px] bg-white">
              <option value="">Select approved assessor...</option>
              {approvedAssessors.map((a) => <option key={a.id} value={a.id}>{a.full_name || a.email}</option>)}
            </select>
            <button type="submit" disabled={!candId || !assessorId} className="h-10 px-4 rounded-[8px] bg-[#1D5FA7] hover:bg-[#164A85] disabled:opacity-50 text-white text-[13px] font-medium">
              Assign Assessor
            </button>
          </div>
          {assignments.length > 0 && (
            <div className="text-[12px] text-[#64748B] pt-1">
              Active assignments: {assignments.filter((a) => a.status === 'active').length} total.
            </div>
          )}
        </form>
      )}

      <div className="bg-white rounded-[12px] border border-[#111827]/10 overflow-hidden">
        <div className="px-5 py-4 border-b border-[#111827]/10 flex flex-wrap items-center justify-between gap-3">
          <div className="text-[15px] font-medium text-[#111827] capitalize">
            {mode} Directory ({filtered.length})
          </div>
          <div className="relative w-64">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={1.5} />
            <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name or email" className="w-full h-9 pl-9 pr-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
          </div>
        </div>
        <div className="divide-y divide-[#111827]/10">
          {filtered.map((p) => (
            <div key={p.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-[13px]">
              <div>
                <div className="font-medium text-[#111827]">{p.full_name || 'Unnamed user'}</div>
                <div className="text-[12px] text-[#64748B]">
                  {p.email} · <span className="capitalize font-medium text-[#0B2545]">{p.role}</span> · status: {p.account_status || 'active'}
                  {p.assessor_reg_id ? ` · Reg: ${p.assessor_reg_id}` : ''}
                </div>
              </div>
              {p.role !== 'admin' && (
                <div className="flex flex-wrap gap-1.5">
                  {p.role === 'candidate' ? (
                    <button
                      type="button"
                      onClick={() => handleUpdateUser(p, { role: 'assessor', assessor_approved: true, account_status: 'active' }, `Promoted ${p.email} to approved assessor`)}
                      className="h-8 px-3 rounded-[6px] border border-[#111827]/15 bg-white hover:bg-[#F4F6F9] text-[12px] inline-flex items-center gap-1"
                    >
                      <UserCheck className="w-3.5 h-3.5 text-[#15803D]" strokeWidth={1.5} />
                      <span>Promote to Assessor</span>
                    </button>
                  ) : p.assessor_approved ? (
                    <button
                      type="button"
                      onClick={() => handleUpdateUser(p, { assessor_approved: false, account_status: 'disabled' }, `Disabled assessor ${p.email}`)}
                      className="h-8 px-3 rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] text-[12px] inline-flex items-center gap-1"
                    >
                      <UserX className="w-3.5 h-3.5" strokeWidth={1.5} />
                      <span>Disable Assessor</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleUpdateUser(p, { assessor_approved: true, account_status: 'active' }, `Approved assessor ${p.email}`)}
                      className="h-8 px-3 rounded-[6px] bg-[#15803D] text-white text-[12px] inline-flex items-center gap-1"
                    >
                      <UserCheck className="w-3.5 h-3.5" strokeWidth={1.5} />
                      <span>Approve Assessor</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AdminInstitutionsSection({
  adminId,
  mode,
  awardingBodies,
  agencies,
  onReload,
  onBanner,
}: {
  adminId: string;
  mode: 'ab' | 'aa';
  awardingBodies: AwardingBody[];
  agencies: AssessmentAgency[];
  onReload: () => Promise<void>;
  onBanner: (b: { type: 'success' | 'error'; text: string } | null) => void;
}) {
  const [name, setName] = useState('');
  const [orgType, setOrgType] = useState(mode === 'ab' ? 'Sector Skill Council / Awarding Body' : 'Assessment Agency');
  const [website, setWebsite] = useState('');
  const [refCode, setRefCode] = useState('');
  const [notes, setNotes] = useState('');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const slug = `${mode}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString().slice(-4)}`;
    const table = mode === 'ab' ? 'awarding_bodies' : 'assessment_agencies';
    const { error } =
      mode === 'ab'
        ? await supabase.from('awarding_bodies').insert({
            slug,
            name: name.trim(),
            organisation_type: orgType.trim(),
            official_website: website.trim(),
            recognition_reference: refCode.trim(),
            verification_status: 'public_reference_verified',
          })
        : await supabase.from('assessment_agencies').insert({
            slug,
            name: name.trim(),
            organisation_type: orgType.trim(),
            official_website: website.trim(),
            empanelment_reference: refCode.trim(),
            sop_notes: notes.trim(),
            verification_status: 'public_reference_verified',
          });
    if (error) {
      onBanner({ type: 'error', text: error.message });
      return;
    }
    await supabase.from('audit_logs').insert({
      actor_id: adminId,
      actor_role: 'admin',
      action: `${mode}_created`,
      entity_type: table,
      summary: `Added ${mode.toUpperCase()} record: ${name.trim()}`,
    });
    setName('');
    setWebsite('');
    setRefCode('');
    setNotes('');
    onBanner({ type: 'success', text: `${mode === 'ab' ? 'Awarding Body' : 'Assessment Agency'} record added.` });
    await onReload();
  };

  const handleDelete = async (id: string, label: string) => {
    if (!window.confirm(`Delete "${label}"?`)) return;
    const table = mode === 'ab' ? 'awarding_bodies' : 'assessment_agencies';
    const { error } = await supabase.from(table).delete().eq('id', id);
    if (error) onBanner({ type: 'error', text: error.message });
    else await onReload();
  };

  return (
    <div className="space-y-6">
      <div className="p-3.5 rounded-[10px] bg-[#FFFBEB] border border-[#FDE68A] text-[12px] text-[#92400E]">
        <strong>Institutional boundary:</strong> Maintaining AB/AA directory records does not imply formal partnership, affiliation, or legal delegation of authority.
      </div>

      <form onSubmit={handleAdd} className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-3">
        <div className="flex items-center gap-2 text-[15px] font-medium text-[#111827]">
          <Building2 className="w-4 h-4 text-[#1D5FA7]" strokeWidth={1.5} />
          <span>Add {mode === 'ab' ? 'Awarding Body (AB)' : 'Assessment Agency (AA)'} Record</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Organisation name *" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
          <input type="text" value={orgType} onChange={(e) => setOrgType(e.target.value)} placeholder="Organisation type" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
          <input type="url" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="Official website URL" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
          <input type="text" value={refCode} onChange={(e) => setRefCode(e.target.value)} placeholder={mode === 'ab' ? 'Recognition reference' : 'Empanelment reference'} className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
        </div>
        {mode === 'aa' && (
          <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Assessment SOP / checklist summary" className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
        )}
        <button type="submit" className="h-9 px-4 rounded-[8px] bg-[#1D5FA7] hover:bg-[#164A85] text-white text-[13px] font-medium inline-flex items-center gap-1.5">
          <Plus className="w-4 h-4" strokeWidth={1.5} />
          <span>Add Record</span>
        </button>
      </form>

      <div className="bg-white rounded-[12px] border border-[#111827]/10 divide-y divide-[#111827]/10">
        {(mode === 'ab' ? awardingBodies : agencies).map((item) => (
          <div key={item.id} className="px-5 py-4 flex flex-wrap items-start justify-between gap-3 text-[13px]">
            <div className="space-y-0.5">
              <div className="font-medium text-[#111827]">{item.name}</div>
              <div className="text-[12px] text-[#64748B]">
                {item.organisation_type} · {item.official_website || 'No URL'} · Status: {item.verification_status}
              </div>
              <div className="text-[11px] text-[#92400E]">{item.relationship_disclaimer}</div>
            </div>
            <button type="button" onClick={() => handleDelete(item.id, item.name)} className="h-8 px-2.5 rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]">
              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
