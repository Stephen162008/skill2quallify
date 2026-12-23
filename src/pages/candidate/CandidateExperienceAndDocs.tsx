import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Edit3,
  Trash2,
  Upload,
  Eye,
  RefreshCw,
  WifiOff,
  CheckCircle2,
  Sparkles,
  RotateCcw,
  X,
  AlertTriangle,
  FileText,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { enhanceActivityWithAi } from '../../services/api';
import {
  VOICE_LANGUAGES,
  VoiceDictationButton,
  appendSpokenText,
} from '../../components/VoiceDictationButton';
import {
  INDIA_STATES_AND_DISTRICTS,
  INDIA_STATES_SORTED,
} from '../../data/indiaLocations';
import { getPresetsForRole } from '../../data/tradePresets';
import type { CandidateOfflineExperienceDraft } from '../../lib/offlineDb';
import {
  queueCandidateExperienceOffline,
  resolveCandidateExperienceConflict,
  syncCandidateExperienceQueue,
} from '../../lib/candidateSync';
import type { CandidateEvidenceFile, CandidateProfile, ExperienceRecord } from '../../types/platform';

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

function calculateDurationMonths(startStr: string, endStr: string): number | null {
  if (!startStr) return null;
  const start = new Date(`${startStr}T00:00:00`);
  const end = endStr ? new Date(`${endStr}T00:00:00`) : new Date();
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  if (end < start) return 0;
  if (
    end.getFullYear() === start.getFullYear() &&
    end.getMonth() === start.getMonth() &&
    end.getDate() === start.getDate()
  ) {
    return 0;
  }
  const rawMonths =
    (end.getFullYear() - start.getFullYear()) * 12 +
    (end.getMonth() - start.getMonth()) +
    (end.getDate() - start.getDate() >= 15 ? 1 : 0);
  return Math.min(600, Math.max(1, rawMonths));
}

const WORD_NUMBERS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  fifteen: 15,
  eighteen: 18,
  twenty: 20,
};

function extractMentionedDurationMonths(text: string): { months: number; snippet: string } | null {
  if (!text) return null;
  const numYears = text.match(/\b(\d+(?:\.\d+)?)\s*(?:\+\s*)?(?:years?|yrs?)\b/i);
  if (numYears) {
    return { months: Math.round(parseFloat(numYears[1]) * 12), snippet: numYears[0] };
  }
  const numMonths = text.match(/\b(\d+)\s*(?:months?|mos?)\b/i);
  if (numMonths) {
    return { months: parseInt(numMonths[1], 10), snippet: numMonths[0] };
  }
  const wordYears = text.match(
    /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty)\s+(?:years?|yrs?)\b/i
  );
  if (wordYears) {
    const val = WORD_NUMBERS[wordYears[1].toLowerCase()];
    if (val) return { months: val * 12, snippet: wordYears[0] };
  }
  return null;
}

export function CandidateExperienceSection({
  userId,
  isOnline,
  experiences,
  candidateProfile,
  offlineQueue,
  onReload,
  onBanner,
}: {
  userId: string;
  isOnline: boolean;
  experiences: ExperienceRecord[];
  candidateProfile?: CandidateProfile | null;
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
  const [customOccupation, setCustomOccupation] = useState('');
  const [organisation, setOrganisation] = useState('');
  const [customOrganisation, setCustomOrganisation] = useState('');
  const [selectedState, setSelectedState] = useState('');
  const [selectedDistrict, setSelectedDistrict] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [durationMonths, setDurationMonths] = useState(12);
  const [activities, setActivities] = useState('');
  const [originalActivitiesBeforeAi, setOriginalActivitiesBeforeAi] = useState<string | null>(null);
  const [enhancingAi, setEnhancingAi] = useState(false);
  const [voiceLang, setVoiceLang] = useState('en-IN');
  const [toolsUsed, setToolsUsed] = useState('');
  const [techniquesApplied, setTechniquesApplied] = useState('');
  const [responsibilities, setResponsibilities] = useState('');
  const [attachFile, setAttachFile] = useState<File | null>(null);
  const [attachDesc, setAttachDesc] = useState('');
  const [attachPreviewUrl, setAttachPreviewUrl] = useState<string | null>(null);
  const [confirmBeforeSubmit, setConfirmBeforeSubmit] = useState(false);
  const [durationConfirmed, setDurationConfirmed] = useState(false);

  useEffect(() => {
    if (!attachFile) {
      setAttachPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(attachFile);
    setAttachPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [attachFile]);

  const narrativeDuration = useMemo(
    () => extractMentionedDurationMonths(`${activities} ${responsibilities}`),
    [activities, responsibilities]
  );
  const hasDurationConflict = Boolean(
    narrativeDuration && Math.abs(narrativeDuration.months - Number(durationMonths || 0)) >= 6
  );

  const rolePresets = useMemo(() => getPresetsForRole(jobRole), [jobRole]);
  const useStructuredDropdowns = expType !== 'other' && jobRole.trim().length >= 2;
  const availableDistricts = useMemo(
    () => (selectedState ? INDIA_STATES_AND_DISTRICTS[selectedState] || [] : []),
    [selectedState]
  );

  const effectiveOccupation =
    useStructuredDropdowns && occupation === '__custom__'
      ? customOccupation.trim()
      : occupation.trim();

  const effectiveOrganisation =
    useStructuredDropdowns && organisation === '__custom__'
      ? customOrganisation.trim()
      : organisation.trim();

  const composedLocation = [
    selectedDistrict.trim(),
    selectedState.trim(),
    pinCode.trim() ? `PIN ${pinCode.trim()}` : '',
  ]
    .filter(Boolean)
    .join(', ');

  const resetForm = () => {
    setEditing(null);
    setStep(0);
    setConfirmBeforeSubmit(false);
    setDurationConfirmed(false);
    setExpType('employment');
    setJobRole('');
    setOccupation('');
    setCustomOccupation('');
    setOrganisation('');
    setCustomOrganisation('');
    setSelectedState('');
    setSelectedDistrict('');
    setPinCode('');
    setStartDate('');
    setEndDate('');
    setDurationMonths(12);
    setActivities('');
    setOriginalActivitiesBeforeAi(null);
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
    setCustomOccupation('');
    setOrganisation(e.organisation || '');
    setCustomOrganisation('');

    // Parse "District, State, PIN 530001" back if possible
    const loc = e.location || '';
    const pinMatch = loc.match(/\b(\d{6})\b/);
    setPinCode(pinMatch ? pinMatch[1] : '');
    const matchedState = INDIA_STATES_SORTED.find((st) =>
      loc.toLowerCase().includes(st.toLowerCase())
    );
    setSelectedState(matchedState || '');
    const matchedDist = matchedState
      ? (INDIA_STATES_AND_DISTRICTS[matchedState] || []).find((d) =>
          loc.toLowerCase().includes(d.toLowerCase())
        )
      : '';
    setSelectedDistrict(matchedDist || '');

    setStartDate(e.start_date || '');
    setEndDate(e.end_date || '');
    setDurationMonths(e.duration_months || 1);
    setActivities(e.activities || e.tasks_performed || '');
    setOriginalActivitiesBeforeAi(null);
    setToolsUsed(e.tools_used || '');
    setTechniquesApplied(e.techniques_applied || '');
    setResponsibilities(e.responsibilities || e.description || '');
    setAttachFile(null);
    setAttachDesc('');
    setWizardOpen(true);
  };

  const handleEnhanceActivity = async () => {
    if (activities.trim().length < 3) {
      onBanner({ type: 'error', text: 'Please type a short phrase first (e.g. "work in switches and wires") before clicking Fix my writing.' });
      return;
    }
    if (!isOnline) {
      onBanner({ type: 'error', text: 'Local AI Enhance requires the backend to verify your session.' });
      return;
    }
    setEnhancingAi(true);
    onBanner(null);
    try {
      const prevText = activities;
      const res = await enhanceActivityWithAi({
        text: prevText,
        job_role: jobRole.trim(),
        occupation: effectiveOccupation,
      });
      setOriginalActivitiesBeforeAi(prevText);
      setActivities(res.enhanced_text);
      onBanner({
        type: 'success',
        text: `Enhanced with local Ollama (${res.model}) in ${Math.max(1, Math.round(res.duration_ms / 1000))}s. Review and edit if needed.`,
      });
    } catch (err) {
      onBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Local AI Enhance failed. Check that Ollama & FastAPI are running.',
      });
    } finally {
      setEnhancingAi(false);
    }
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
    if (status === 'submitted' && hasDurationConflict && !durationConfirmed) {
      onBanner({
        type: 'error',
        text: 'Please resolve or confirm the conflicting experience duration in the Review screen before submitting.',
      });
      setStep(4);
      return;
    }
    if (status === 'submitted' && !confirmBeforeSubmit) {
      onBanner({
        type: 'error',
        text: 'Please tick the confirmation checkbox in Step 5 before submitting your experience.',
      });
      setStep(4);
      return;
    }

    setSaving(true);
    onBanner(null);

    const payload: CandidateOfflineExperienceDraft['payload'] = {
      experience_type: expType,
      job_role: jobRole.trim(),
      occupation: effectiveOccupation || jobRole.trim(),
      organisation: effectiveOrganisation,
      location: composedLocation,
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

      const originalTextToSave =
        originalActivitiesBeforeAi !== null
          ? originalActivitiesBeforeAi.trim()
          : editing?.original_activities || '';

      let savedExpId = editing?.id || null;
      if (editing) {
        const { error } = await supabase
          .from('experiences')
          .update({
            ...payload,
            original_activities: originalTextToSave,
            version: (editing.version || 1) + 1,
            updated_at: new Date().toISOString(),
          })
          .eq('id', editing.id)
          .eq('user_id', userId);
        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from('experiences')
          .insert({
            user_id: userId,
            ...payload,
            original_activities: originalTextToSave,
          })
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

      // Synchronise candidate_profiles duration (and fill blank trade/location) so Profile, Dashboard & PDF stay consistent
      if (status === 'submitted') {
        const { data: allUserExps } = await supabase
          .from('experiences')
          .select('duration_months, status')
          .eq('user_id', userId);
        const totalMonths = (allUserExps || []).reduce(
          (acc, r) => acc + Math.max(0, Number(r.duration_months || 0)),
          0
        );
        const syncedYears = Math.round((totalMonths / 12) * 10) / 10;
        const cpUpdate: Record<string, unknown> = {
          user_id: userId,
          years_experience: syncedYears,
          updated_at: new Date().toISOString(),
        };
        if (!candidateProfile?.trade && (effectiveOccupation || jobRole.trim())) {
          cpUpdate.trade = effectiveOccupation || jobRole.trim();
        }
        await supabase.from('candidate_profiles').upsert(cpUpdate, { onConflict: 'user_id' });

        // Sync state/district/location into profiles if currently blank
        if (selectedState || selectedDistrict || composedLocation) {
          const { data: profRow } = await supabase
            .from('profiles')
            .select('state, district, location')
            .eq('id', userId)
            .maybeSingle();
          const profPatch: Record<string, string> = {};
          if (!profRow?.state && selectedState) profPatch.state = selectedState;
          if (!profRow?.district && selectedDistrict) profPatch.district = selectedDistrict;
          if (!profRow?.location && composedLocation) profPatch.location = composedLocation;
          if (Object.keys(profPatch).length > 0) {
            await supabase
              .from('profiles')
              .update({ ...profPatch, updated_at: new Date().toISOString() })
              .eq('id', userId);
          }
        }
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
                <input
                  type="text"
                  value={jobRole}
                  onChange={(e) => {
                    const nextRole = e.target.value;
                    setJobRole(nextRole);
                    if (expType !== 'other') {
                      const nextPresets = getPresetsForRole(nextRole);
                      if (nextPresets.matched && (!occupation || !nextPresets.occupations.includes(occupation))) {
                        setOccupation(nextPresets.occupations[0]);
                      }
                    }
                  }}
                  placeholder="e.g. Electrician, Tailor, Plumber, Welder, Mechanic"
                  className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px]"
                />
                {expType !== 'other' && jobRole.trim().length >= 2 && (
                  <p className="text-[11px] text-[#1D5FA7] mt-1">
                    {rolePresets.matched
                      ? 'Matching Occupation / Trade & Organisation dropdown options loaded.'
                      : 'Select from Occupation / Trade & Organisation dropdowns or choose "Other".'}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-[13px] font-medium text-[#111827] mb-1">Occupation / Trade</label>
                {useStructuredDropdowns ? (
                  <div className="space-y-2">
                    <select
                      value={
                        rolePresets.occupations.includes(occupation) || occupation === '__custom__'
                          ? occupation
                          : occupation
                          ? '__custom__'
                          : ''
                      }
                      onChange={(e) => {
                        setOccupation(e.target.value);
                        if (e.target.value !== '__custom__') setCustomOccupation('');
                      }}
                      className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px] bg-white"
                    >
                      <option value="">Select Occupation / Trade...</option>
                      {rolePresets.occupations.map((opt) => (
                        <option key={opt} value={opt}>{opt}</option>
                      ))}
                      <option value="__custom__">Other (enter manually)</option>
                    </select>
                    {(occupation === '__custom__' || (occupation && !rolePresets.occupations.includes(occupation))) && (
                      <input
                        type="text"
                        value={occupation === '__custom__' ? customOccupation : occupation}
                        onChange={(e) => {
                          setOccupation('__custom__');
                          setCustomOccupation(e.target.value);
                        }}
                        placeholder="Enter your occupation or trade"
                        className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]"
                      />
                    )}
                  </div>
                ) : (
                  <input
                    type="text"
                    value={occupation}
                    onChange={(e) => setOccupation(e.target.value)}
                    placeholder="e.g. Tailoring, Electrical Wiring, Plumbing"
                    className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px]"
                  />
                )}
              </div>

              <div>
                <label className="block text-[13px] font-medium text-[#111827] mb-1">Organisation / Workplace (optional)</label>
                {useStructuredDropdowns ? (
                  <div className="space-y-2">
                    <select
                      value={
                        rolePresets.organisations.includes(organisation) || organisation === '__custom__'
                          ? organisation
                          : organisation
                          ? '__custom__'
                          : ''
                      }
                      onChange={(e) => {
                        setOrganisation(e.target.value);
                        if (e.target.value !== '__custom__') setCustomOrganisation('');
                      }}
                      className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px] bg-white"
                    >
                      <option value="">Select Organisation / Workplace...</option>
                      {rolePresets.organisations.map((opt) => (
                        <option key={opt} value={opt}>{opt}</option>
                      ))}
                      <option value="__custom__">Other (enter workplace name)</option>
                    </select>
                    {(organisation === '__custom__' || (organisation && !rolePresets.organisations.includes(organisation))) && (
                      <input
                        type="text"
                        value={organisation === '__custom__' ? customOrganisation : organisation}
                        onChange={(e) => {
                          setOrganisation('__custom__');
                          setCustomOrganisation(e.target.value);
                        }}
                        placeholder="Enter workshop, contractor, or shop name"
                        className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]"
                      />
                    )}
                  </div>
                ) : (
                  <input
                    type="text"
                    value={organisation}
                    onChange={(e) => setOrganisation(e.target.value)}
                    placeholder="e.g. Local tailoring shop / Self-employed"
                    className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px]"
                  />
                )}
              </div>

              <div>
                <label className="block text-[13px] font-medium text-[#111827] mb-1">Select State (India)</label>
                <select
                  value={selectedState}
                  onChange={(e) => {
                    setSelectedState(e.target.value);
                    setSelectedDistrict('');
                  }}
                  className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px] bg-white"
                >
                  <option value="">Select State / UT...</option>
                  {INDIA_STATES_SORTED.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[13px] font-medium text-[#111827] mb-1">District</label>
                <select
                  value={selectedDistrict}
                  disabled={!selectedState}
                  onChange={(e) => setSelectedDistrict(e.target.value)}
                  className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px] bg-white disabled:bg-[#F4F6F9] disabled:text-[#94A3B8]"
                >
                  <option value="">{selectedState ? `Select District in ${selectedState}...` : 'Select State first'}</option>
                  {availableDistricts.map((dist) => (
                    <option key={dist} value={dist}>{dist}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[13px] font-medium text-[#111827] mb-1">PIN Code</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={pinCode}
                  onChange={(e) => setPinCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="e.g. 530001"
                  className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px] font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block text-[13px] font-medium text-[#111827] mb-1">Start date (optional)</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    setStartDate(nextStart);
                    const computed = calculateDurationMonths(nextStart, endDate);
                    if (computed !== null) setDurationMonths(computed);
                  }}
                  className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px]"
                />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-[#111827] mb-1">End date (leave blank if current)</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => {
                    const nextEnd = e.target.value;
                    setEndDate(nextEnd);
                    const computed = calculateDurationMonths(startDate, nextEnd);
                    if (computed !== null) setDurationMonths(computed);
                  }}
                  className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px]"
                />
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
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <label className="block text-[13px] font-medium text-[#111827]">Work activities &amp; tasks performed *</label>
                  <label className="inline-flex items-center gap-1.5 text-[12px] text-[#475569]">
                    <span>Voice language:</span>
                    <select
                      value={voiceLang}
                      onChange={(e) => setVoiceLang(e.target.value)}
                      className="h-7 px-2 rounded-[6px] border border-[#111827]/15 bg-white text-[12px] text-[#111827]"
                    >
                      {VOICE_LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="relative">
                  <textarea
                    rows={5}
                    value={activities}
                    onChange={(e) => setActivities(e.target.value)}
                    placeholder="Describe in plain words what you do day to day, e.g. work in switches and wires... (type or click Speak)"
                    className="w-full p-3 pb-12 rounded-[8px] border border-[#111827]/15 text-[14px]"
                  />
                  <div className="absolute bottom-2.5 right-2.5 flex flex-wrap items-center justify-end gap-1.5">
                    <VoiceDictationButton
                      compact
                      lang={voiceLang}
                      onTranscript={(spoken) => setActivities((prev) => appendSpokenText(prev, spoken))}
                    />
                    {originalActivitiesBeforeAi !== null && (
                      <button
                        type="button"
                        onClick={() => {
                          setActivities(originalActivitiesBeforeAi);
                          setOriginalActivitiesBeforeAi(null);
                        }}
                        className="h-8 px-2.5 rounded-[6px] border border-[#111827]/15 bg-white hover:bg-[#F4F6F9] text-[12px] text-[#475569] inline-flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" strokeWidth={1.5} />
                        <span>Undo</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={enhancingAi || activities.trim().length < 3 || !isOnline}
                      onClick={handleEnhanceActivity}
                      title="Fix my writing using local Ollama gemma4:26b"
                      className="h-8 px-3 rounded-[6px] bg-[#0B2545] hover:bg-[#163A66] disabled:opacity-45 text-white text-[12px] font-medium inline-flex items-center gap-1.5 shadow-xs transition-colors"
                    >
                      <Sparkles className={`w-3.5 h-3.5 text-[#D99B16] ${enhancingAi ? 'animate-spin' : ''}`} strokeWidth={1.75} />
                      <span>{enhancingAi ? 'Fixing...' : 'Fix my writing'}</span>
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-[#64748B] mt-1">
                  Uses local Ollama <code className="font-mono">gemma4:26b</code> to polish your wording without inventing unstated skills.
                </p>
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
                  File attachments require internet connectivity. You can submit your text experience offline now and upload documents in &ldquo;My Documents&rdquo; once online.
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
              {attachFile && attachPreviewUrl && (
                <div className="p-3 rounded-[8px] bg-[#F8FAFC] border border-[#111827]/10 flex items-center gap-3">
                  {attachFile.type.startsWith('image/') ? (
                    <img
                      src={attachPreviewUrl}
                      alt={attachFile.name}
                      className="w-16 h-16 rounded-[6px] object-cover border border-[#111827]/10 shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-[6px] bg-[#EFF6FF] border border-[#BFDBFE] flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5 text-[#1D5FA7]" strokeWidth={1.5} />
                    </div>
                  )}
                  <div className="min-w-0 flex-1 text-[12px]">
                    <div className="font-medium text-[#111827] truncate">{attachFile.name}</div>
                    <div className="text-[#64748B]">{(attachFile.size / 1024).toFixed(0)} KB · Ready to upload</div>
                    <a
                      href={attachPreviewUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#1D5FA7] hover:underline inline-block mt-0.5"
                    >
                      Open preview
                    </a>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAttachFile(null)}
                    className="h-7 px-2 rounded text-[11px] text-[#B91C1C] hover:bg-[#FEF2F2]"
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4 text-[13px]">
              <div className="bg-[#F4F6F9] rounded-[10px] border border-[#111827]/10 p-4 space-y-3">
                <div className="font-medium text-[#0B2545] text-[14px]">Review all submitted details before final submission</div>

                {/* Section 1: Experience Type */}
                <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#111827]/8">
                  <div>
                    <strong>1. Experience Type:</strong> {EXP_TYPES.find((t) => t.value === expType)?.label}
                  </div>
                  <button type="button" onClick={() => setStep(0)} className="text-[12px] text-[#1D5FA7] hover:underline shrink-0">
                    Edit
                  </button>
                </div>

                {/* Section 2: Work Details */}
                <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#111827]/8">
                  <div className="space-y-1">
                    <div><strong>2. Role / Occupation:</strong> {jobRole || '—'}{effectiveOccupation ? ` (${effectiveOccupation})` : ''}</div>
                    <div><strong>Organisation:</strong> {effectiveOrganisation || 'Independent'}</div>
                    <div>
                      <strong>Duration:</strong> {durationMonths} months ({(Number(durationMonths || 0) / 12).toFixed(1)} years)
                      {startDate ? ` · Start: ${startDate}` : ''}
                      {endDate ? ` · End: ${endDate}` : startDate ? ' · Current' : ''}
                    </div>
                    {composedLocation && <div><strong>Location:</strong> {composedLocation}</div>}
                  </div>
                  <button type="button" onClick={() => setStep(1)} className="text-[12px] text-[#1D5FA7] hover:underline shrink-0">
                    Edit
                  </button>
                </div>

                {/* Section 3: Activities, Tools, Techniques & Responsibilities */}
                <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#111827]/8">
                  <div className="space-y-1.5">
                    <div><strong>3. Activities &amp; Tasks:</strong> {activities || '—'}</div>
                    {originalActivitiesBeforeAi && originalActivitiesBeforeAi.trim() !== activities.trim() && (
                      <div className="text-[12px] text-[#475569] bg-white px-2.5 py-1.5 rounded-[6px] border border-[#111827]/10">
                        <strong>Original candidate description (preserved):</strong> {originalActivitiesBeforeAi}
                      </div>
                    )}
                    <div><strong>Tools &amp; Equipment:</strong> {toolsUsed || 'Not specified'}</div>
                    <div><strong>Techniques &amp; Methods Applied:</strong> {techniquesApplied || 'Not specified'}</div>
                    {responsibilities && <div><strong>Responsibilities &amp; Safety Habits:</strong> {responsibilities}</div>}
                  </div>
                  <button type="button" onClick={() => setStep(2)} className="text-[12px] text-[#1D5FA7] hover:underline shrink-0">
                    Edit
                  </button>
                </div>

                {/* Section 4: Document Preview */}
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1.5 flex-1">
                    <div><strong>4. Supporting Document:</strong> {attachFile ? attachFile.name : 'None attached in this step'}</div>
                    {attachFile && attachPreviewUrl && (
                      <div className="flex items-center gap-3 pt-1">
                        {attachFile.type.startsWith('image/') ? (
                          <img
                            src={attachPreviewUrl}
                            alt={attachFile.name}
                            className="w-20 h-20 rounded-[6px] object-cover border border-[#111827]/15"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-[6px] bg-white border border-[#BFDBFE] flex items-center justify-center">
                            <FileText className="w-5 h-5 text-[#1D5FA7]" strokeWidth={1.5} />
                          </div>
                        )}
                        <div className="text-[12px] text-[#475569]">
                          {attachDesc && <div>Note: {attachDesc}</div>}
                          <a href={attachPreviewUrl} target="_blank" rel="noreferrer" className="text-[#1D5FA7] hover:underline">
                            Preview attached file
                          </a>
                        </div>
                      </div>
                    )}
                  </div>
                  <button type="button" onClick={() => setStep(3)} className="text-[12px] text-[#1D5FA7] hover:underline shrink-0">
                    Edit
                  </button>
                </div>
              </div>

              {/* Duration conflict confirmation (never silently picks a value) */}
              {hasDurationConflict && narrativeDuration && (
                <div className="p-4 rounded-[10px] bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] space-y-2.5">
                  <div className="flex items-start gap-2 font-medium">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                    <span>Please confirm your experience duration</span>
                  </div>
                  <p className="text-[12px]">
                    Your Duration field says <strong>{durationMonths} months ({(Number(durationMonths) / 12).toFixed(1)} years)</strong>, while your written description mentions <strong>&ldquo;{narrativeDuration.snippet}&rdquo; ({narrativeDuration.months} months)</strong>. Choose which duration is correct so your profile and PDF reports stay consistent:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDurationMonths(narrativeDuration.months);
                        setDurationConfirmed(true);
                      }}
                      className="h-8 px-3 rounded-[6px] bg-[#0B2545] text-white text-[12px] font-medium"
                    >
                      Use {narrativeDuration.months} months ({narrativeDuration.snippet})
                    </button>
                    <button
                      type="button"
                      onClick={() => setDurationConfirmed(true)}
                      className={`h-8 px-3 rounded-[6px] border text-[12px] font-medium ${
                        durationConfirmed
                          ? 'bg-[#DCFCE7] border-[#86EFAC] text-[#15803D]'
                          : 'bg-white border-[#FDE68A] text-[#92400E]'
                      }`}
                    >
                      {durationConfirmed ? `Confirmed: keep ${durationMonths} months` : `Keep ${durationMonths} months`}
                    </button>
                  </div>
                </div>
              )}

              {/* Explicit final submission confirmation */}
              <label className="flex items-start gap-2.5 p-3.5 rounded-[8px] bg-white border border-[#111827]/12 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmBeforeSubmit}
                  onChange={(e) => setConfirmBeforeSubmit(e.target.checked)}
                  className="mt-0.5 rounded border-[#111827]/25"
                />
                <span className="text-[12px] text-[#334155]">
                  I confirm that the work details, duration, and documents above are accurate. I understand that submitted experience is self-declared and requires practical verification by an authorised human assessor.
                </span>
              </label>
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
        candidateProfile &&
        (candidateProfile.trade ||
          (candidateProfile.years_experience ?? 0) > 0 ||
          (candidateProfile.claimed_skills?.length ?? 0) > 0 ||
          (candidateProfile.work_history?.length ?? 0) > 0 ||
          candidateProfile.self_declaration_notes) ? (
          <div className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-[15px] font-medium text-[#111827]">
                    Declared Profile Background
                  </h3>
                  <span className="px-2 py-0.5 rounded-[6px] bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] text-[11px] font-medium">
                    From your profile
                  </span>
                </div>
                <p className="text-[12px] text-[#64748B] mt-0.5">
                  This background comes from your earlier profile declaration. Add it as a structured experience record to run AI skill extraction and document uploads.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const firstHistory = candidateProfile.work_history?.[0];
                  resetForm();
                  setJobRole(firstHistory?.role || candidateProfile.trade || '');
                  setOccupation(candidateProfile.trade || '');
                  setOrganisation(firstHistory?.employer_or_context || '');
                  setDurationMonths(
                    firstHistory?.duration_months ||
                      Math.max(1, (candidateProfile.years_experience || 1) * 12)
                  );
                  setActivities(
                    firstHistory?.tasks_performed ||
                      candidateProfile.self_declaration_notes ||
                      (candidateProfile.claimed_skills?.length
                        ? `Experienced in: ${candidateProfile.claimed_skills.join(', ')}`
                        : '')
                  );
                  setToolsUsed(firstHistory?.tools_used || '');
                  setStep(1);
                  setWizardOpen(true);
                }}
                className="h-9 px-3.5 rounded-[8px] bg-[#1D5FA7] hover:bg-[#164A85] text-white text-[12px] font-medium shrink-0"
              >
                Add as structured experience
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#111827]/10 text-[13px]">
              {candidateProfile.trade && (
                <div>
                  <span className="text-[#64748B]">Primary Trade:</span>{' '}
                  <strong className="font-medium text-[#111827]">{candidateProfile.trade}</strong>
                </div>
              )}
              {(candidateProfile.years_experience ?? 0) > 0 && (
                <div>
                  <span className="text-[#64748B]">Declared Experience:</span>{' '}
                  <strong className="font-medium text-[#111827]">
                    {candidateProfile.years_experience} year{candidateProfile.years_experience === 1 ? '' : 's'}
                  </strong>
                </div>
              )}
            </div>

            {candidateProfile.claimed_skills && candidateProfile.claimed_skills.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {candidateProfile.claimed_skills.map((skill, idx) => (
                  <span
                    key={`${skill}-${idx}`}
                    className="px-2.5 py-1 rounded-full bg-[#F4F6F9] border border-[#111827]/10 text-[12px] text-[#334155]"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            )}

            {candidateProfile.work_history && candidateProfile.work_history.length > 0 && (
              <div className="space-y-2 pt-1">
                {candidateProfile.work_history.map((wh) => (
                  <div
                    key={wh.id}
                    className="p-3 rounded-[8px] bg-[#F8FAFC] border border-[#111827]/10 text-[12px] space-y-0.5"
                  >
                    <div className="font-medium text-[#111827]">
                      {wh.role || candidateProfile.trade}
                      {wh.employer_or_context ? ` · ${wh.employer_or_context}` : ''}
                      {wh.duration_months ? ` · ${wh.duration_months} months` : ''}
                    </div>
                    {wh.tasks_performed && <div className="text-[#475569]">{wh.tasks_performed}</div>}
                  </div>
                ))}
              </div>
            )}

            {candidateProfile.self_declaration_notes && (
              <p className="text-[13px] text-[#334155]">{candidateProfile.self_declaration_notes}</p>
            )}
          </div>
        ) : (
          <div className="bg-white rounded-[12px] border border-[#111827]/10 p-8 text-center text-[14px] text-[#475569]">
            No work experience records yet. Click <strong>Add Experience</strong> above to start the 5-step wizard.
          </div>
        )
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
