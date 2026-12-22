import React, { useState } from 'react';
import {
  Plus,
  Edit3,
  Trash2,
  Upload,
  Eye,
  RefreshCw,
  WifiOff,
  CheckCircle2,
  AlertTriangle,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import type { CandidateOfflineExperienceDraft } from '../../lib/offlineDb';
import {
  queueCandidateExperienceOffline,
  resolveCandidateExperienceConflict,
  syncCandidateExperienceQueue,
} from '../../lib/candidateSync';
import type { CandidateEvidenceFile, ExperienceRecord } from '../../types/platform';

const EXP_TYPES: { value: ExperienceRecord['experience_type']; label: string }[] = [
  { value: 'employment', label: 'Employment / Job' },
  { value: 'apprenticeship', label: 'Apprenticeship' },
  { value: 'informal_work', label: 'Informal work' },
  { value: 'self_learning', label: 'Self-learning' },
  { value: 'independent_practical_work', label: 'Independent practical work' },
  { value: 'other', label: 'Other relevant experience' },
];

const STEPS = [
  '1. Experience Type',
  '2. Work Details',
  '3. Activities & Skills',
  '4. Supporting Documents',
  '5. Review & Submit',
];

export function CandidateExperienceSection({
  userId,
  isOnline,
  experiences,
  offlineQueue,
  onReload,
  onBanner,
}: {
  userId: string;
  isOnline: boolean;
  experiences: ExperienceRecord[];
  offlineQueue: CandidateOfflineExperienceDraft[];
  onReload: () => Promise<void>;
  onBanner: (b: { type: 'success' | 'error' | 'info'; text: string } | null) => void;
}) {
  const [wizardOpen, setWizardOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [editing, setEditing] = useState<ExperienceRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [showSubmittedPopup, setShowSubmittedPopup] = useState(false);

  const [expType, setExpType] = useState<ExperienceRecord['experience_type']>('employment');
  const [jobRole, setJobRole] = useState('');
  const [occupation, setOccupation] = useState('');
  const [organisation, setOrganisation] = useState('');
  const [location, setLocation] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [durationMonths, setDurationMonths] = useState(12);
  const [activities, setActivities] = useState('');
  const [toolsUsed, setToolsUsed] = useState('');
  const [techniquesApplied, setTechniquesApplied] = useState('');
  const [responsibilities, setResponsibilities] = useState('');
  const [attachFile, setAttachFile] = useState<File | null>(null);
  const [attachDesc, setAttachDesc] = useState('');

  const resetForm = () => {
    setEditing(null);
    setStep(0);
    setExpType('employment');
    setJobRole('');
    setOccupation('');
    setOrganisation('');
    setLocation('');
    setStartDate('');
    setEndDate('');
    setDurationMonths(12);
    setActivities('');
    setToolsUsed('');
    setTechniquesApplied('');
    setResponsibilities('');
    setAttachFile(null);
    setAttachDesc('');
  };

  const openNew = () => {
    resetForm();
    setWizardOpen(true);
  };

  const openEdit = (e: ExperienceRecord) => {
    setEditing(e);
    setStep(0);
    setExpType(e.experience_type);
    setJobRole(e.job_role);
    setOccupation(e.occupation || '');
    setOrganisation(e.organisation || '');
    setLocation(e.location || '');
    setStartDate(e.start_date || '');
    setEndDate(e.end_date || '');
    setDurationMonths(e.duration_months || 1);
    setActivities(e.activities || e.tasks_performed || '');
    setToolsUsed(e.tools_used || '');
    setTechniquesApplied(e.techniques_applied || '');
    setResponsibilities(e.responsibilities || e.description || '');
    setAttachFile(null);
    setAttachDesc('');
    setWizardOpen(true);
  };

  const handleSaveExperience = async (status: 'draft' | 'submitted') => {
    if (jobRole.trim().length < 2) {
      onBanner({ type: 'error', text: 'Please enter a job role or experience title (Step 2).' });
      setStep(1);
      return;
    }
    if (status === 'submitted' && activities.trim().length < 10) {
      onBanner({ type: 'error', text: 'Please describe the work activities performed (at least 10 characters) in Step 3.' });
      setStep(2);
      return;
    }

    setSaving(true);
    onBanner(null);

    const payload: CandidateOfflineExperienceDraft['payload'] = {
      experience_type: expType,
      job_role: jobRole.trim(),
      occupation: occupation.trim() || jobRole.trim(),
      organisation: organisation.trim(),
      location: location.trim(),
      start_date: startDate || null,
      end_date: endDate || null,
      duration_months: Math.max(0, Number(durationMonths) || 0),
      activities: activities.trim(),
      tasks_performed: activities.trim(),
      tools_used: toolsUsed.trim(),
      techniques_applied: techniquesApplied.trim(),
      responsibilities: responsibilities.trim(),
      description: responsibilities.trim() || activities.trim(),
      status,
    };

    try {
      if (!isOnline) {
        await queueCandidateExperienceOffline({
          ownerUserId: userId,
          experienceId: editing?.id || null,
          expectedVersion: editing?.version || 0,
          payload,
        });
        resetForm();
        setWizardOpen(false);
        await onReload();
        onBanner({
          type: 'info',
          text: 'Saved offline in IndexedDB (Pending Uploads). Synchronize when internet connectivity returns.',
        });
        return;
      }

      let savedExpId = editing?.id || null;
      if (editing) {
        const { error } = await supabase
          .from('experiences')
          .update({
            ...payload,
            version: (editing.version || 1) + 1,
            updated_at: new Date().toISOString(),
          })
          .eq('id', editing.id)
          .eq('user_id', userId);
        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from('experiences')
          .insert({ user_id: userId, ...payload })
          .select('id')
          .single();
        if (error) throw error;
        savedExpId = data.id;
      }

      // Optional document upload on Step 4
      if (attachFile && savedExpId) {
        if (attachFile.size > 10 * 1024 * 1024) {
          throw new Error('Supporting document must be under 10 MB.');
        }
        const safeName = attachFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const storagePath = `${userId}/${Date.now()}-${safeName}`;
        const { error: upErr } = await supabase.storage
          .from('candidate-documents')
          .upload(storagePath, attachFile, { upsert: false });
        if (upErr) throw upErr;

        await supabase.from('candidate_evidence_files').insert({
          user_id: userId,
          experience_id: savedExpId,
          experience_entry_id: savedExpId,
          storage_path: storagePath,
          original_filename: attachFile.name,
          mime_type: attachFile.type || 'application/octet-stream',
          file_size: attachFile.size,
          evidence_type: 'experience_document',
          description: attachDesc.trim(),
          verification_status: 'submitted',
        });
      }

      // Mark prior AI skills & matches stale so outdated results are clearly flagged
      await Promise.all([
        supabase.from('candidate_identified_skills').update({ is_stale: true }).eq('user_id', userId),
        supabase.from('qualification_matches').update({ is_stale: true }).eq('user_id', userId),
      ]);

      resetForm();
      setWizardOpen(false);
      await onReload();
      if (status === 'submitted') {
        setShowSubmittedPopup(true);
      } else {
        onBanner({ type: 'success', text: 'Experience draft saved to Supabase.' });
      }
    } catch (err) {
      onBanner({ type: 'error', text: err instanceof Error ? err.message : 'Failed to save experience.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (e: ExperienceRecord) => {
    if (!window.confirm(`Delete experience "${e.job_role}"? This cannot be undone.`)) return;
    const { error } = await supabase.from('experiences').delete().eq('id', e.id).eq('user_id', userId);
    if (error) {
      onBanner({ type: 'error', text: error.message });
    } else {
      await Promise.all([
        supabase.from('candidate_identified_skills').update({ is_stale: true }).eq('user_id', userId),
        supabase.from('qualification_matches').update({ is_stale: true }).eq('user_id', userId),
      ]);
      onBanner({ type: 'success', text: 'Experience deleted. Re-run Skills Identified to refresh results.' });
      await onReload();
    }
  };

  const handleSyncOffline = async () => {
    setSyncing(true);
    try {
      const res = await syncCandidateExperienceQueue(userId);
      await onReload();
      onBanner({
        type: res.conflicts > 0 || res.failed > 0 ? 'error' : 'success',
        text: `Synced ${res.synced} draft(s). Conflicts: ${res.conflicts}, Failed: ${res.failed}.`,
      });
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Pending Offline Uploads Banner */}
      {offlineQueue.length > 0 && (
        <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-[12px] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[14px] font-medium text-[#92400E]">
              <WifiOff className="w-4 h-4" strokeWidth={1.5} />
              <span>Pending Offline Uploads ({offlineQueue.length})</span>
            </div>
            <button
              type="button"
              disabled={!isOnline || syncing}
              onClick={handleSyncOffline}
              className="h-9 px-3.5 rounded-[8px] bg-[#0B2545] hover:bg-[#163A66] disabled:opacity-50 text-white text-[13px] font-medium inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} strokeWidth={1.5} />
              <span>{syncing ? 'Syncing...' : 'Sync to Supabase'}</span>
            </button>
          </div>
          <div className="space-y-2">
            {offlineQueue.map((item) => (
              <div key={item.operationId} className="bg-white rounded-[8px] border border-[#FDE68A] p-3 flex flex-wrap items-center justify-between gap-2 text-[13px]">
                <div>
                  <span className="font-medium text-[#111827]">{item.payload.job_role}</span>
                  <span className="ml-2 font-mono text-[11px] text-[#92400E]">[{item.status}]</span>
                  {item.errorMessage && <div className="text-[12px] text-[#B91C1C] mt-0.5">{item.errorMessage}</div>}
                </div>
                {item.status === 'conflict' && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await resolveCandidateExperienceConflict(userId, item.operationId, 'keep_local');
                        await onReload();
                      }}
                      className="h-8 px-2.5 rounded-[6px] bg-[#1D5FA7] text-white text-[12px]"
                    >
                      Keep my offline version
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await resolveCandidateExperienceConflict(userId, item.operationId, 'discard_local');
                        await onReload();
                      }}
                      className="h-8 px-2.5 rounded-[6px] border border-[#111827]/15 text-[12px]"
                    >
                      Keep server version
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Header + Add CTA */}
      <div className="bg-white rounded-[12px] border border-[#111827]/10 p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[16px] font-medium text-[#111827]">Work &amp; Practical Experience History</h2>
          <p className="text-[13px] text-[#475569] mt-0.5">
            Submitted experiences remain clearly labelled as candidate-provided until practically verified by an authorised assessor.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="h-10 px-4 rounded-[8px] bg-[#1D5FA7] hover:bg-[#164A85] text-white text-[14px] font-medium inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" strokeWidth={1.75} />
          <span>Add Experience (5-Step Wizard)</span>
        </button>
      </div>

      {/* 5-Step Wizard */}
      {wizardOpen && (
        <div className="bg-white rounded-[12px] border-2 border-[#1D5FA7]/30 p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[16px] font-medium text-[#0B2545]">
              {editing ? `Edit Experience: ${editing.job_role}` : 'New Experience Submission'}
            </h3>
            <button
              type="button"
              onClick={() => { setWizardOpen(false); resetForm(); }}
              className="text-[13px] text-[#64748B] hover:text-[#111827]"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {STEPS.map((label, idx) => (
              <button
                key={label}
                type="button"
                onClick={() => setStep(idx)}
                className={`px-2.5 py-2 rounded-[8px] text-[12px] font-medium text-left border transition-colors ${
                  idx === step
                    ? 'bg-[#0B2545] text-white border-[#0B2545]'
                    : idx < step
                    ? 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]'
                    : 'bg-[#F4F6F9] text-[#475569] border-[#111827]/10'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {step === 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {EXP_TYPES.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => setExpType(t.value)}
                  className={`p-4 rounded-[10px] border text-left transition-colors ${
                    expType === t.value
                      ? 'border-[#1D5FA7] bg-[#EEF3F9] text-[#0B2545]'
                      : 'border-[#111827]/12 bg-white hover:bg-[#F4F6F9]'
                  }`}
                >
                  <div className="text-[14px] font-medium">{t.label}</div>
                </button>
              ))}
            </div>
          )}

          {step === 1 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[13px] font-medium text-[#111827] mb-1">Job role / Experience title *</label>
                <input type="text" value={jobRole} onChange={(e) => setJobRole(e.target.value)} placeholder="e.g. Self-employed Tailor or Domestic Electrician" className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px]" />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-[#111827] mb-1">Occupation / Trade</label>
                <input type="text" value={occupation} onChange={(e) => setOccupation(e.target.value)} placeholder="e.g. Tailoring, Electrical Wiring, Plumbing" className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px]" />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-[#111827] mb-1">Organisation / Workplace (optional)</label>
                <input type="text" value={organisation} onChange={(e) => setOrganisation(e.target.value)} placeholder="e.g. Local tailoring shop / Self-employed" className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px]" />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-[#111827] mb-1">Location (Town / District)</label>
                <input type="text" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Visakhapatnam, Andhra Pradesh" className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px]" />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-[#111827] mb-1">Start date (optional)</label>
                <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px]" />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-[#111827] mb-1">End date (leave blank if current)</label>
                <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px]" />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-[#111827] mb-1">Duration (months)</label>
                <input type="number" min={0} max={600} value={durationMonths} onChange={(e) => setDurationMonths(Number(e.target.value))} className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px] tabular-nums" />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <label className="block text-[13px] font-medium text-[#111827] mb-1">Work activities &amp; tasks performed *</label>
                <textarea rows={4} value={activities} onChange={(e) => setActivities(e.target.value)} placeholder="Describe in plain words what you do day to day, e.g. taking body measurements, cutting fabrics, operating sewing machines, stitching garments, performing alterations..." className="w-full p-3 rounded-[8px] border border-[#111827]/15 text-[14px]" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[13px] font-medium text-[#111827] mb-1">Tools &amp; equipment used</label>
                  <input type="text" value={toolsUsed} onChange={(e) => setToolsUsed(e.target.value)} placeholder="e.g. industrial sewing machine, measuring tape, multimeter, pliers" className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px]" />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-[#111827] mb-1">Techniques or methods applied</label>
                  <input type="text" value={techniquesApplied} onChange={(e) => setTechniquesApplied(e.target.value)} placeholder="e.g. pattern drafting, lockstitching, MCB wiring, fault tracing" className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px]" />
                </div>
              </div>
              <div>
                <label className="block text-[13px] font-medium text-[#111827] mb-1">Practical responsibilities &amp; safety habits</label>
                <textarea rows={2} value={responsibilities} onChange={(e) => setResponsibilities(e.target.value)} placeholder="Customer coordination, quality checks, workplace safety practices" className="w-full p-3 rounded-[8px] border border-[#111827]/15 text-[14px]" />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <p className="text-[13px] text-[#475569]">
                Optionally attach a supporting photo, work letter, or record (PDF/JPEG/PNG/WEBP, max 10 MB). Uploaded files are stored privately and marked <strong>Submitted (Unverified)</strong> until reviewed by an assessor.
              </p>
              {!isOnline && (
                <div className="p-3 rounded-[8px] bg-[#FFFBEB] border border-[#FDE68A] text-[12px] text-[#92400E]">
                  File attachments require internet connectivity. You can submit your text experience offline now and upload documents in "My Documents" once online.
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[13px] font-medium text-[#111827] mb-1">Supporting file (optional)</label>
                  <input type="file" disabled={!isOnline} accept=".pdf,image/jpeg,image/png,image/webp" onChange={(e) => setAttachFile(e.target.files?.[0] || null)} className="w-full text-[13px]" />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-[#111827] mb-1">Document note</label>
                  <input type="text" value={attachDesc} onChange={(e) => setAttachDesc(e.target.value)} placeholder="e.g. Photo of completed work or employer letter" className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px]" />
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="bg-[#F4F6F9] rounded-[10px] border border-[#111827]/10 p-4 space-y-2 text-[13px]">
              <div className="font-medium text-[#0B2545] text-[14px]">Review before submitting</div>
              <div><strong>Type:</strong> {EXP_TYPES.find((t) => t.value === expType)?.label}</div>
              <div><strong>Role / Occupation:</strong> {jobRole || '—'} {occupation ? `(${occupation})` : ''}</div>
              <div><strong>Organisation / Duration:</strong> {organisation || 'Independent'} · {durationMonths} months</div>
              <div><strong>Activities:</strong> {activities || '—'}</div>
              {toolsUsed && <div><strong>Tools:</strong> {toolsUsed}</div>}
              {attachFile && <div><strong>Attached document:</strong> {attachFile.name}</div>}
            </div>
          )}

          <div className="pt-3 border-t border-[#111827]/10 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={step === 0}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="h-10 px-4 rounded-[8px] border border-[#111827]/15 bg-white disabled:opacity-40 text-[13px] font-medium"
            >
              Back
            </button>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveExperience('draft')}
                className="h-10 px-4 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#F4F6F9] text-[13px] font-medium"
              >
                {isOnline ? 'Save Draft' : 'Save Offline Draft'}
              </button>
              {step < STEPS.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
                  className="h-10 px-5 rounded-[8px] bg-[#1D5FA7] hover:bg-[#164A85] text-white text-[13px] font-medium"
                >
                  Save &amp; Continue
                </button>
              ) : (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveExperience('submitted')}
                  className="h-10 px-5 rounded-[8px] bg-[#15803D] hover:bg-[#166534] text-white text-[13px] font-medium"
                >
                  {saving ? 'Submitting...' : isOnline ? 'Submit Experience' : 'Queue Offline Submission'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Experience List */}
      {experiences.length === 0 ? (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 p-8 text-center text-[14px] text-[#475569]">
          No work experience records yet. Click <strong>Add Experience</strong> above to start the 5-step wizard.
        </div>
      ) : (
        <div className="space-y-3">
          {experiences.map((exp) => (
            <div key={exp.id} className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[15px] font-medium text-[#111827]">{exp.job_role}</h3>
                    <span className={`px-2 py-0.5 rounded-[6px] text-[11px] font-medium border ${exp.status === 'submitted' ? 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]' : 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]'}`}>
                      {exp.status === 'submitted' ? 'Submitted' : 'Draft'}
                    </span>
                    <span className="px-2 py-0.5 rounded-[6px] bg-[#F4F6F9] text-[#475569] text-[11px]">
                      Self-declared (unverified)
                    </span>
                  </div>
                  <div className="text-[12px] text-[#64748B] mt-0.5">
                    {EXP_TYPES.find((t) => t.value === exp.experience_type)?.label} · {exp.organisation || 'Independent'} · {exp.duration_months} months
                    {exp.location ? ` · ${exp.location}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={() => openEdit(exp)} className="h-8 px-2.5 rounded-[6px] border border-[#111827]/12 bg-white hover:bg-[#F4F6F9] text-[12px] inline-flex items-center gap-1">
                    <Edit3 className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>Edit</span>
                  </button>
                  <button type="button" onClick={() => handleDelete(exp)} className="h-8 px-2.5 rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] text-[12px] inline-flex items-center gap-1">
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                  </button>
                </div>
              </div>
              <p className="text-[13px] text-[#334155] leading-relaxed">{exp.activities || exp.tasks_performed}</p>
              {exp.tools_used && (
                <div className="text-[12px] text-[#64748B]"><strong>Tools:</strong> {exp.tools_used}</div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Submission Confirmation Popup */}
      {showSubmittedPopup && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setShowSubmittedPopup(false)}
        >
          <div className="w-full max-w-md rounded-[12px] bg-white border border-[#111827]/10 p-6 shadow-xl text-center space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto w-12 h-12 rounded-full bg-[#F0FDF4] border border-[#BBF7D0] flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6 text-[#15803D]" strokeWidth={1.75} />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-[18px] font-medium text-[#111827]">Submitted</h3>
              <p className="text-[14px] text-[#475569]">
                Your experience details have been submitted and saved to Supabase. You will be notified in a short time.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowSubmittedPopup(false)}
              className="h-10 w-full rounded-[8px] bg-[#1D5FA7] hover:bg-[#164A85] text-white text-[14px] font-medium"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function CandidateDocumentsSection({
  userId,
  experiences,
  docs,
  onReload,
  onBanner,
}: {
  userId: string;
  experiences: ExperienceRecord[];
  docs: CandidateEvidenceFile[];
  onReload: () => Promise<void>;
  onBanner: (b: { type: 'success' | 'error' | 'info'; text: string } | null) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [docType, setDocType] = useState('experience_document');
  const [expId, setExpId] = useState('');
  const [desc, setDesc] = useState('');
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState<{ url: string; name: string; mime: string } | null>(null);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      onBanner({ type: 'error', text: 'File must be under 10 MB.' });
      return;
    }
    setUploading(true);
    onBanner(null);
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = `${userId}/${Date.now()}-${safeName}`;
      const { error: upErr } = await supabase.storage
        .from('candidate-documents')
        .upload(path, file, { upsert: false });
      if (upErr) throw upErr;

      const { error: dbErr } = await supabase.from('candidate_evidence_files').insert({
        user_id: userId,
        experience_id: expId || null,
        experience_entry_id: expId || '',
        storage_path: path,
        original_filename: file.name,
        mime_type: file.type || 'application/octet-stream',
        file_size: file.size,
        evidence_type: docType,
        description: desc.trim(),
        verification_status: 'submitted',
      });
      if (dbErr) throw dbErr;

      setFile(null);
      setDesc('');
      onBanner({ type: 'success', text: 'Document uploaded privately (marked Submitted — Unverified).' });
      await onReload();
    } catch (err) {
      onBanner({ type: 'error', text: err instanceof Error ? err.message : 'Upload failed.' });
    } finally {
      setUploading(false);
    }
  };

  const openPreview = async (doc: CandidateEvidenceFile) => {
    const bucket = doc.storage_path.startsWith('candidate/') ? 'assessment-evidence' : 'candidate-documents';
    const { data, error } = await supabase.storage.from(bucket).createSignedUrl(doc.storage_path, 300);
    if (error || !data?.signedUrl) {
      onBanner({ type: 'error', text: 'Could not generate private preview URL.' });
      return;
    }
    setPreview({ url: data.signedUrl, name: doc.original_filename, mime: doc.mime_type });
  };

  const handleDelete = async (doc: CandidateEvidenceFile) => {
    if (doc.verification_status === 'verified') {
      onBanner({ type: 'error', text: 'Verified evidence cannot be deleted.' });
      return;
    }
    if (!window.confirm(`Remove "${doc.original_filename}"?`)) return;
    const bucket = doc.storage_path.startsWith('candidate/') ? 'assessment-evidence' : 'candidate-documents';
    await supabase.storage.from(bucket).remove([doc.storage_path]);
    await supabase.from('candidate_evidence_files').delete().eq('id', doc.id).eq('user_id', userId);
    onBanner({ type: 'success', text: 'Document removed.' });
    await onReload();
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleUpload} className="bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-4">
        <div>
          <h2 className="text-[16px] font-medium text-[#111827]">Upload Supporting Evidence</h2>
          <p className="text-[13px] text-[#475569] mt-0.5">
            Upload work photos, apprenticeship letters, or employment records (PDF, JPEG, PNG, WEBP up to 10 MB). Stored in private Supabase Storage with Row Level Security.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[12px] font-medium text-[#111827] mb-1">File *</label>
            <input type="file" accept=".pdf,image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files?.[0] || null)} className="w-full text-[13px]" />
          </div>
          <div>
            <label className="block text-[12px] font-medium text-[#111827] mb-1">Document type</label>
            <select value={docType} onChange={(e) => setDocType(e.target.value)} className="w-full h-10 px-2.5 rounded-[8px] border border-[#111827]/15 text-[13px] bg-white">
              <option value="experience_document">Experience letter / record</option>
              <option value="work_photo">Work sample photograph</option>
              <option value="apprenticeship_record">Apprenticeship record</option>
              <option value="other_evidence">Other supporting evidence</option>
            </select>
          </div>
          <div>
            <label className="block text-[12px] font-medium text-[#111827] mb-1">Link to experience</label>
            <select value={expId} onChange={(e) => setExpId(e.target.value)} className="w-full h-10 px-2.5 rounded-[8px] border border-[#111827]/15 text-[13px] bg-white">
              <option value="">General profile evidence</option>
              {experiences.map((ex) => (
                <option key={ex.id} value={ex.id}>{ex.job_role}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[12px] font-medium text-[#111827] mb-1">Short description</label>
            <input type="text" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="What does this show?" className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
          </div>
        </div>

        <button
          type="submit"
          disabled={!file || uploading}
          className="h-10 px-4 rounded-[8px] bg-[#1D5FA7] hover:bg-[#164A85] disabled:opacity-50 text-white text-[13px] font-medium inline-flex items-center gap-1.5"
        >
          <Upload className="w-4 h-4" strokeWidth={1.5} />
          <span>{uploading ? 'Uploading...' : 'Upload Document'}</span>
        </button>
      </form>

      <div className="bg-white rounded-[12px] border border-[#111827]/10 overflow-hidden">
        <div className="px-5 py-4 border-b border-[#111827]/10 text-[15px] font-medium text-[#111827]">
          Uploaded Documents ({docs.length})
        </div>
        {docs.length === 0 ? (
          <div className="p-6 text-[13px] text-[#475569]">No documents uploaded yet.</div>
        ) : (
          <div className="divide-y divide-[#111827]/10">
            {docs.map((d) => (
              <div key={d.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-[13px]">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-[#111827]">{d.original_filename}</span>
                    <span className={`px-2 py-0.5 rounded-[6px] text-[11px] font-medium border ${d.verification_status === 'verified' ? 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]' : 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]'}`}>
                      {d.verification_status === 'verified' ? 'Assessor Verified' : 'Submitted (Unverified)'}
                    </span>
                  </div>
                  <div className="text-[12px] text-[#64748B] mt-0.5">
                    {d.evidence_type.replace(/_/g, ' ')} · {Math.max(1, Math.round(d.file_size / 1024))} KB
                    {d.description ? ` · ${d.description}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => openPreview(d)} className="h-8 px-3 rounded-[6px] border border-[#111827]/15 bg-white hover:bg-[#F4F6F9] text-[12px] inline-flex items-center gap-1">
                    <Eye className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>Preview</span>
                  </button>
                  {d.verification_status !== 'verified' && (
                    <button type="button" onClick={() => handleDelete(d)} className="h-8 px-2.5 rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]">
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Private Signed-URL Preview Modal */}
      {preview && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setPreview(null)}>
          <div className="bg-white rounded-[12px] max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-3 border-b border-[#111827]/10 flex items-center justify-between">
              <div className="text-[14px] font-medium text-[#111827] truncate">{preview.name}</div>
              <button type="button" onClick={() => setPreview(null)} className="h-8 w-8 rounded-[6px] inline-flex items-center justify-center hover:bg-[#F4F6F9]">
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>
            <div className="p-4 flex-1 overflow-auto bg-[#F4F6F9] flex items-center justify-center">
              {preview.mime.startsWith('image/') ? (
                <img src={preview.url} alt={preview.name} className="max-h-[68vh] object-contain rounded-[8px]" />
              ) : (
                <iframe src={preview.url} title={preview.name} className="w-full h-[68vh] rounded-[8px] bg-white" />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
