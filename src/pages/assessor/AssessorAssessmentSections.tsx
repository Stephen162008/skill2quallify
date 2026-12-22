import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Calendar, ClipboardCheck, Download, FileText, ArrowRight } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { downloadPdfReport } from '../../services/api';
import { AssessmentStatusBadge } from '../../components/StatusBadges';
import type {
  Assessment,
  AuditLogRecord,
  ExtendedProfile,
  ExtendedQualificationFramework,
} from '../../types/platform';

export function AssessorAssessmentsAndScheduling({
  assessorId,
  candidates,
  frameworks,
  assessments,
  mode,
  onReload,
  onBanner,
}: {
  assessorId: string;
  candidates: ExtendedProfile[];
  frameworks: ExtendedQualificationFramework[];
  assessments: Assessment[];
  mode: 'management' | 'scheduling';
  onReload: () => Promise<void>;
  onBanner: (b: { type: 'success' | 'error'; text: string } | null) => void;
}) {
  const navigate = useNavigate();
  const [candId, setCandId] = useState(candidates[0]?.id || '');
  const [fwId, setFwId] = useState(frameworks[0]?.id || '');
  const [schedAt, setSchedAt] = useState('');
  const [schedLoc, setSchedLoc] = useState('');
  const [schedMode, setSchedMode] = useState('in_person');
  const [aaRef, setAaRef] = useState('');
  const [instructions, setInstructions] = useState('');
  const [creating, setCreating] = useState(false);

  const handleCreateOrSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!candId || !fwId) return;
    setCreating(true);
    onBanner(null);
    try {
      const { data, error } = await supabase
        .from('assessments')
        .insert({
          candidate_id: candId,
          assessor_id: assessorId,
          framework_id: fwId,
          status: 'in_progress',
          scheduled_at: schedAt ? new Date(schedAt).toISOString() : null,
          schedule_location: schedLoc.trim(),
          schedule_mode: schedMode,
          aa_coordination_ref: aaRef.trim(),
          assessment_instructions: instructions.trim(),
          framework_selection_reason: 'Selected by authorised assessor.',
        })
        .select('id')
        .single();
      if (error) throw error;

      // Notify candidate
      await supabase.from('notifications').insert({
        user_id: candId,
        category: 'assessment',
        title: schedAt ? 'Practical assessment scheduled' : 'RPL assessment started',
        message: schedAt
          ? `Your assessment is scheduled for ${new Date(schedAt).toLocaleString()} (${schedLoc || schedMode}). ${instructions}`
          : 'Your assigned assessor has initiated your competency assessment.',
        created_by: assessorId,
      });

      onBanner({ type: 'success', text: 'Assessment created and candidate notified.' });
      await onReload();
      if (mode === 'management' && data?.id) {
        navigate(`/assessor/assessment/${data.id}`);
      }
    } catch (err) {
      onBanner({ type: 'error', text: err instanceof Error ? err.message : 'Could not create assessment.' });
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleCreateOrSchedule} className="bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-4">
        <div className="flex items-center gap-2">
          {mode === 'scheduling' ? <Calendar className="w-5 h-5 text-[#1D5FA7]" strokeWidth={1.5} /> : <ClipboardCheck className="w-5 h-5 text-[#1D5FA7]" strokeWidth={1.5} />}
          <div>
            <h2 className="text-[16px] font-medium text-[#111827]">
              {mode === 'scheduling' ? 'Schedule Practical Assessment (AA-Coordinated)' : 'Start & Manage Assessments'}
            </h2>
            <p className="text-[12px] text-[#475569]">Select an assigned candidate and applicable qualification framework.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-[12px] font-medium text-[#111827] mb-1">Assigned candidate *</label>
            <select value={candId} onChange={(e) => setCandId(e.target.value)} className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px] bg-white">
              <option value="">Select candidate...</option>
              {candidates.map((c) => <option key={c.id} value={c.id}>{c.full_name || c.email}</option>)}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[12px] font-medium text-[#111827] mb-1">Qualification framework *</label>
            <select value={fwId} onChange={(e) => setFwId(e.target.value)} className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px] bg-white">
              {frameworks.map((f) => <option key={f.id} value={f.id}>{f.title} {f.qualification_code ? `(${f.qualification_code})` : ''}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[12px] font-medium text-[#111827] mb-1">Assessment date &amp; time</label>
            <input type="datetime-local" value={schedAt} onChange={(e) => setSchedAt(e.target.value)} className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
          </div>
          <div>
            <label className="block text-[12px] font-medium text-[#111827] mb-1">Location / Workshop</label>
            <input type="text" value={schedLoc} onChange={(e) => setSchedLoc(e.target.value)} placeholder="e.g. NSRIT Trade Lab / On-site" className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
          </div>
          <div>
            <label className="block text-[12px] font-medium text-[#111827] mb-1">AA Coordination Reference</label>
            <input type="text" value={aaRef} onChange={(e) => setAaRef(e.target.value)} placeholder="e.g. AA-BATCH-2026-01" className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
          </div>
          <div>
            <label className="block text-[12px] font-medium text-[#111827] mb-1">Assessment mode</label>
            <select value={schedMode} onChange={(e) => setSchedMode(e.target.value)} className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px] bg-white">
              <option value="in_person">In-person practical + viva</option>
              <option value="workplace_observation">Workplace on-site observation</option>
              <option value="blended">Blended (evidence + practical)</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[12px] font-medium text-[#111827] mb-1">Candidate instructions</label>
            <input type="text" value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="Tools/PPE or work samples to bring" className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
          </div>
        </div>

        <button type="submit" disabled={!candId || !fwId || creating} className="h-10 px-4 rounded-[8px] bg-[#1D5FA7] hover:bg-[#164A85] disabled:opacity-50 text-white text-[13px] font-medium">
          {creating ? 'Saving...' : mode === 'scheduling' ? 'Save Assessment Schedule' : 'Start Rubric Assessment'}
        </button>
      </form>

      <div className="bg-white rounded-[12px] border border-[#111827]/10 overflow-hidden">
        <div className="px-5 py-4 border-b border-[#111827]/10 text-[15px] font-medium text-[#111827]">
          Active &amp; Scheduled Assessments ({assessments.length})
        </div>
        {assessments.length === 0 ? (
          <div className="p-6 text-[13px] text-[#475569]">No assessments started yet.</div>
        ) : (
          <div className="divide-y divide-[#111827]/10">
            {assessments.map((a) => {
              const cand = candidates.find((c) => c.id === a.candidate_id);
              const fw = frameworks.find((f) => f.id === a.framework_id);
              const ext = a as Assessment & { scheduled_at?: string; schedule_location?: string };
              return (
                <div key={a.id} className="px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-[13px]">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-[#111827]">{cand?.full_name || cand?.email}</span>
                      <AssessmentStatusBadge status={a.status} />
                      {a.signed_off && <span className="px-2 py-0.5 rounded-[6px] bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0] text-[11px] font-medium">Signed off</span>}
                    </div>
                    <div className="text-[12px] text-[#64748B] mt-0.5">
                      {fw?.title || 'Framework'}
                      {ext.scheduled_at ? ` · Scheduled: ${new Date(ext.scheduled_at).toLocaleString()}` : ''}
                      {ext.schedule_location ? ` · ${ext.schedule_location}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link
                      to={`/assessor/assessment/${a.id}`}
                      className="h-9 px-3.5 rounded-[8px] bg-[#0B2545] hover:bg-[#163A66] text-white text-[12px] font-medium inline-flex items-center gap-1.5"
                    >
                      <span>Open Rubric Workspace</span>
                      <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
                    </Link>
                    <Link
                      to={`/profile/${a.id}`}
                      className="h-9 px-3 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#F4F6F9] text-[12px] font-medium inline-flex items-center gap-1"
                    >
                      <FileText className="w-3.5 h-3.5" strokeWidth={1.5} />
                      <span>Profile</span>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export function AssessorReportsAndHistory({
  assessments,
  candidates,
  frameworks,
  auditLogs,
  onBanner,
}: {
  assessments: Assessment[];
  candidates: ExtendedProfile[];
  frameworks: ExtendedQualificationFramework[];
  auditLogs: AuditLogRecord[];
  onBanner: (b: { type: 'success' | 'error'; text: string } | null) => void;
}) {
  return (
    <div className="space-y-6">
      <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-medium text-[#111827]">Assessor Evaluation Reports (PDF)</h2>
            <p className="text-[13px] text-[#475569] mt-0.5">Generate criterion-wise evaluation reports and assessment summaries.</p>
          </div>
          <button
            type="button"
            onClick={async () => {
              try {
                await downloadPdfReport('assessment-summary');
              } catch (err) {
                onBanner({ type: 'error', text: err instanceof Error ? err.message : 'PDF failed' });
              }
            }}
            className="h-9 px-3.5 rounded-[8px] bg-[#0B2545] text-white text-[12px] font-medium inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Download Summary PDF</span>
          </button>
        </div>

        <div className="divide-y divide-[#111827]/10 border border-[#111827]/10 rounded-[10px]">
          {assessments.map((a) => {
            const cand = candidates.find((c) => c.id === a.candidate_id);
            const fw = frameworks.find((f) => f.id === a.framework_id);
            return (
              <div key={a.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-[13px]">
                <div>
                  <span className="font-medium text-[#111827]">{cand?.full_name || cand?.email}</span>
                  <span className="text-[#64748B]"> · {fw?.title}</span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await downloadPdfReport('assessor-evaluation', { assessment_id: a.id });
                    } catch (err) {
                      onBanner({ type: 'error', text: err instanceof Error ? err.message : 'PDF failed' });
                    }
                  }}
                  className="h-8 px-3 rounded-[6px] border border-[#111827]/15 bg-white hover:bg-[#F4F6F9] text-[12px] inline-flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Evaluation PDF</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <div className="bg-white rounded-[12px] border border-[#111827]/10 overflow-hidden">
        <div className="px-5 py-4 border-b border-[#111827]/10 text-[15px] font-medium text-[#111827]">
          Assessment Audit History ({auditLogs.length})
        </div>
        {auditLogs.length === 0 ? (
          <div className="p-6 text-[13px] text-[#475569]">No assessor audit events logged yet.</div>
        ) : (
          <div className="divide-y divide-[#111827]/10 text-[12px]">
            {auditLogs.slice(0, 25).map((log) => (
              <div key={log.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono text-[#1D5FA7] mr-2">{log.action}</span>
                  <span className="text-[#111827]">{log.summary}</span>
                </div>
                <span className="font-mono text-[#64748B]">{new Date(log.created_at).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
