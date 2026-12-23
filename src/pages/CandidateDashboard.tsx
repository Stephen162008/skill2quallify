import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  Trash2,
  Edit3,
  CheckCircle2,
  FileText,
  AlertCircle,
  Sparkles,
  Upload,
  Download,
  RefreshCw,
  ThumbsUp,
  AlertTriangle,
} from 'lucide-react';
import { AppLayout } from '../components/Layout';
import {
  AssessmentStatusBadge,
  EvidenceStageBadge,
  FrameworkSourceBadge,
} from '../components/StatusBadges';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { suggestQualificationFrameworks } from '../lib/matcher';
import type {
  Assessment,
  CandidateEvidenceFile,
  CandidateIdentifiedSkill,
  CandidateProfile,
  QualificationFramework,
  WorkHistoryEntry,
} from '../types/database';

interface AssessmentWithFramework extends Assessment {
  framework?: QualificationFramework;
}

const LOCAL_AI_BASE_URL =
  ((import.meta.env.VITE_LOCAL_AI_URL as string | undefined) || '/api/local-ai').replace(/\/+$/, '');

const COMMON_TRADES = [
  'Electrician',
  'Plumber',
  'Automotive',
  'Welder',
  'Carpenter',
  'AC & Refrigeration Technician',
  'Solar PV Installer',
  'Other',
];

const EXP_TYPE_LABELS: Record<NonNullable<WorkHistoryEntry['experience_type']>, string> = {
  employment: 'Employment / Job',
  apprenticeship: 'Apprenticeship',
  self_learning: 'Self-learning',
  independent_practical_work: 'Independent practical work',
  other: 'Other experience',
};

const WIZARD_STEPS = [
  '1. Type',
  '2. Details',
  '3. Activities & tools',
  '4. Document (optional)',
  '5. Review',
];

export function CandidateDashboard() {
  const { profile, user, refreshProfile } = useAuth();
  const userId = user?.id || profile?.id;

  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [location, setLocation] = useState(profile?.location || '');

  const [trade, setTrade] = useState('Electrician');
  const [yearsExperience, setYearsExperience] = useState<number>(0);
  const [workHistory, setWorkHistory] = useState<WorkHistoryEntry[]>([]);
  const [claimedSkillsText, setClaimedSkillsText] = useState('');
  const [previousTraining, setPreviousTraining] = useState('');
  const [selfDeclarationNotes, setSelfDeclarationNotes] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submittedAt, setSubmittedAt] = useState<string | null>(null);

  const [assessments, setAssessments] = useState<AssessmentWithFramework[]>([]);
  const [frameworks, setFrameworks] = useState<QualificationFramework[]>([]);
  const [identifiedSkills, setIdentifiedSkills] = useState<CandidateIdentifiedSkill[]>([]);
  const [evidenceDocs, setEvidenceDocs] = useState<CandidateEvidenceFile[]>([]);

  // 5-Step Experience Wizard state
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState(0);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [wType, setWType] = useState<NonNullable<WorkHistoryEntry['experience_type']>>('employment');
  const [wRole, setWRole] = useState('');
  const [wOrg, setWOrg] = useState('');
  const [wLoc, setWLoc] = useState('');
  const [wMonths, setWMonths] = useState(12);
  const [wTasks, setWTasks] = useState('');
  const [wTools, setWTools] = useState('');
  const [wSkills, setWSkills] = useState('');
  const [wFile, setWFile] = useState<File | null>(null);
  const [wFileDesc, setWFileDesc] = useState('');

  // Standalone Document Upload state
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docType, setDocType] = useState('experience_document');
  const [docDesc, setDocDesc] = useState('');
  const [uploadingDoc, setUploadingDoc] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [runningAi, setRunningAi] = useState(false);
  const [showSubmitPopup, setShowSubmitPopup] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadData = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    try {
      const [
        { data: cp },
        { data: assessRows },
        { data: fwRows },
        { data: skillRows },
        { data: docRows },
      ] = await Promise.all([
        supabase.from('candidate_profiles').select('*').eq('user_id', userId).maybeSingle(),
        supabase
          .from('assessments')
          .select('*, framework:qualification_frameworks!assessments_framework_id_fkey(*)')
          .eq('candidate_id', userId)
          .order('created_at', { ascending: false }),
        supabase.from('qualification_frameworks').select('*').eq('is_active', true).order('title'),
        supabase
          .from('candidate_identified_skills')
          .select('*')
          .eq('user_id', userId)
          .order('category', { ascending: true }),
        supabase
          .from('candidate_evidence_files')
          .select('*')
          .eq('user_id', userId)
          .order('uploaded_at', { ascending: false }),
      ]);

      if (cp) {
        const c = cp as CandidateProfile;
        setTrade(c.trade || 'Electrician');
        setYearsExperience(Number(c.years_experience || 0));
        setWorkHistory(Array.isArray(c.work_history) ? c.work_history : []);
        setClaimedSkillsText((c.claimed_skills || []).join(', '));
        setPreviousTraining(c.previous_training || '');
        setSelfDeclarationNotes(c.self_declaration_notes || '');
        setSubmitted(Boolean(c.self_declaration_submitted));
        setSubmittedAt(c.self_declaration_submitted_at);
      }

      if (assessRows) setAssessments(assessRows as unknown as AssessmentWithFramework[]);
      if (fwRows) setFrameworks(fwRows as QualificationFramework[]);
      if (skillRows) setIdentifiedSkills(skillRows as CandidateIdentifiedSkill[]);
      if (docRows) setEvidenceDocs(docRows as CandidateEvidenceFile[]);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name || '');
      setPhone(profile.phone || '');
      setLocation(profile.location || '');
    }
    void loadData();
  }, [profile, loadData]);

  const markSkillsStale = async () => {
    if (!userId || identifiedSkills.length === 0) return;
    await supabase
      .from('candidate_identified_skills')
      .update({ is_stale: true })
      .eq('user_id', userId);
    setIdentifiedSkills((prev) => prev.map((s) => ({ ...s, is_stale: true })));
  };

  const persistProfileAndHistory = async (
    nextWorkHistory: WorkHistoryEntry[],
    submitDeclaration: boolean,
    markStale = true
  ) => {
    if (!userId) return;
    const skillsArray = claimedSkillsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const { error: profErr } = await supabase
      .from('profiles')
      .update({
        full_name: fullName.trim(),
        phone: phone.trim(),
        location: location.trim(),
      })
      .eq('id', userId);
    if (profErr) throw profErr;

    const now = new Date().toISOString();
    const nextSubmitted = submitDeclaration ? true : submitted;
    const nextSubmittedAt = submitDeclaration ? now : submittedAt;

    const { error: cpErr } = await supabase.from('candidate_profiles').upsert(
      {
        user_id: userId,
        trade,
        years_experience: Number(yearsExperience) || 0,
        work_history: nextWorkHistory,
        claimed_skills: skillsArray,
        previous_training: previousTraining.trim(),
        self_declaration_notes: selfDeclarationNotes.trim(),
        self_declaration_submitted: nextSubmitted,
        self_declaration_submitted_at: nextSubmittedAt,
        updated_at: now,
      },
      { onConflict: 'user_id' }
    );
    if (cpErr) throw cpErr;

    setSubmitted(nextSubmitted);
    setSubmittedAt(nextSubmittedAt);
    if (markStale) await markSkillsStale();
    await refreshProfile();
  };

  const handleSave = async (submitDeclaration: boolean) => {
    setSaving(true);
    setMessage(null);
    try {
      await persistProfileAndHistory(workHistory, submitDeclaration, true);
      if (submitDeclaration) {
        await loadData();
        setClaimedSkillsText('');
        setPreviousTraining('');
        setSelfDeclarationNotes('');
        setShowSubmitPopup(true);
      }
      setMessage({
        type: 'success',
        text: submitDeclaration
          ? 'Submitted. You will be notified in a short time.'
          : 'Profile draft saved.',
      });
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save profile.',
      });
    } finally {
      setSaving(false);
    }
  };

  const openNewWizard = () => {
    setEditingEntryId(null);
    setWType('employment');
    setWRole('');
    setWOrg('');
    setWLoc(location);
    setWMonths(12);
    setWTasks('');
    setWTools('');
    setWSkills('');
    setWFile(null);
    setWFileDesc('');
    setWizardStep(0);
    setWizardOpen(true);
  };

  const openEditWizard = (entry: WorkHistoryEntry) => {
    setEditingEntryId(entry.id);
    setWType(entry.experience_type || 'employment');
    setWRole(entry.role);
    setWOrg(entry.employer_or_context);
    setWLoc(entry.location);
    setWMonths(entry.duration_months);
    setWTasks(entry.tasks_performed);
    setWTools(entry.tools_used || '');
    setWSkills(entry.skills_applied || '');
    setWFile(null);
    setWFileDesc('');
    setWizardStep(0);
    setWizardOpen(true);
  };

  const uploadCandidateFile = async (
    fileToUpload: File,
    expEntryId: string,
    evidenceType: string,
    description: string
  ) => {
    if (!userId) return;
    if (fileToUpload.size > 5 * 1024 * 1024) {
      throw new Error('Document must be under 5 MB.');
    }
    const safeName = fileToUpload.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `candidate/${userId}/${Date.now()}-${safeName}`;
    const { error: upErr } = await supabase.storage
      .from('assessment-evidence')
      .upload(storagePath, fileToUpload, { upsert: false });
    if (upErr) throw upErr;

    const { data: inserted, error: dbErr } = await supabase
      .from('candidate_evidence_files')
      .insert({
        user_id: userId,
        experience_entry_id: expEntryId,
        storage_path: storagePath,
        original_filename: fileToUpload.name,
        mime_type: fileToUpload.type || 'application/octet-stream',
        file_size: fileToUpload.size,
        evidence_type: evidenceType,
        description: description.trim(),
        verification_status: 'submitted',
      })
      .select('*')
      .single();
    if (dbErr) throw dbErr;
    setEvidenceDocs((prev) => [inserted as CandidateEvidenceFile, ...prev]);
  };

  const handleWizardSubmit = async () => {
    if (wRole.trim().length < 2 || wTasks.trim().length < 10) {
      setMessage({ type: 'error', text: 'Please fill in your role title and at least 10 characters of activities.' });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const entryId = editingEntryId || `wh-${Date.now()}`;
      const newEntry: WorkHistoryEntry = {
        id: entryId,
        experience_type: wType,
        role: wRole.trim(),
        employer_or_context: wOrg.trim(),
        location: wLoc.trim(),
        duration_months: Math.max(1, Number(wMonths) || 1),
        tasks_performed: wTasks.trim(),
        tools_used: wTools.trim(),
        skills_applied: wSkills.trim(),
      };
      const nextHistory = editingEntryId
        ? workHistory.map((w) => (w.id === editingEntryId ? newEntry : w))
        : [newEntry, ...workHistory];

      setWorkHistory(nextHistory);
      await persistProfileAndHistory(nextHistory, false, true);

      if (wFile) {
        await uploadCandidateFile(wFile, entryId, 'experience_document', wFileDesc);
      }

      setWizardOpen(false);
      setMessage({
        type: 'success',
        text: editingEntryId
          ? 'Experience updated. Re-run local AI skill identification to refresh your potential skills.'
          : 'Experience added through the 5-step wizard.',
      });
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save experience entry.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteWorkEntry = async (entry: WorkHistoryEntry) => {
    if (!window.confirm(`Delete experience "${entry.role || 'entry'}"?`)) return;
    const nextHistory = workHistory.filter((w) => w.id !== entry.id);
    setWorkHistory(nextHistory);
    try {
      await persistProfileAndHistory(nextHistory, false, true);
      setMessage({ type: 'success', text: 'Experience removed. Previous AI skills marked stale.' });
    } catch (err) {
      setMessage({ type: 'error', text: err instanceof Error ? err.message : 'Delete failed.' });
    }
  };

  const handleStandaloneDocUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docFile) return;
    setUploadingDoc(true);
    setMessage(null);
    try {
      await uploadCandidateFile(docFile, '', docType, docDesc);
      setDocFile(null);
      setDocDesc('');
      setMessage({ type: 'success', text: 'Document uploaded (status: Submitted — unverified).' });
    } catch (err) {
      setMessage({ type: 'error', text: err instanceof Error ? err.message : 'Upload failed.' });
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleDownloadDoc = async (doc: CandidateEvidenceFile) => {
    const { data, error } = await supabase.storage
      .from('assessment-evidence')
      .createSignedUrl(doc.storage_path, 120);
    if (error || !data?.signedUrl) {
      setMessage({ type: 'error', text: 'Unable to open document.' });
      return;
    }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  };

  const handleDeleteDoc = async (doc: CandidateEvidenceFile) => {
    if (!window.confirm(`Remove "${doc.original_filename}"?`)) return;
    await supabase.storage.from('assessment-evidence').remove([doc.storage_path]);
    await supabase.from('candidate_evidence_files').delete().eq('id', doc.id);
    setEvidenceDocs((prev) => prev.filter((d) => d.id !== doc.id));
    setMessage({ type: 'success', text: 'Document removed.' });
  };

  const handleIdentifySkills = async () => {
    if (!userId) return;
    setRunningAi(true);
    setMessage(null);
    try {
      await persistProfileAndHistory(workHistory, false, false);
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) throw new Error('Active login session required.');

      const res = await fetch(`${LOCAL_AI_BASE_URL}/identify-skills`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({}),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        skills?: CandidateIdentifiedSkill[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(payload.error || `Local AI service returned HTTP ${res.status}.`);
      }
      setIdentifiedSkills(payload.skills || []);
      setMessage({
        type: 'success',
        text: `Identified ${(payload.skills || []).length} potential skills using local Ollama.`,
      });
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Local AI skill identification unavailable.',
      });
    } finally {
      setRunningAi(false);
    }
  };

  const handleSkillFeedback = async (
    skillId: string,
    feedback: 'accurate' | 'needs_correction'
  ) => {
    await supabase
      .from('candidate_identified_skills')
      .update({ candidate_feedback: feedback })
      .eq('id', skillId);
    setIdentifiedSkills((prev) =>
      prev.map((s) => (s.id === skillId ? { ...s, candidate_feedback: feedback } : s))
    );
  };

  const claimedSkillsList = useMemo(
    () =>
      claimedSkillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    [claimedSkillsText]
  );

  const groupedSkills = useMemo(() => {
    return identifiedSkills.reduce<Record<string, CandidateIdentifiedSkill[]>>((acc, s) => {
      if (!acc[s.category]) acc[s.category] = [];
      acc[s.category].push(s);
      return acc;
    }, {});
  }, [identifiedSkills]);

  const hasStaleSkills = identifiedSkills.some((s) => s.is_stale);

  // Preliminary qualification matching across all active trade frameworks
  const preliminaryMatches = useMemo(() => {
    const combinedSkills = [
      ...claimedSkillsList,
      ...identifiedSkills.map((s) => s.skill_name),
    ];
    return suggestQualificationFrameworks(
      {
        trade,
        years_experience: yearsExperience,
        claimed_skills: combinedSkills,
        work_history: workHistory,
        previous_training: previousTraining,
        self_declaration_notes: selfDeclarationNotes,
      },
      frameworks
    );
  }, [
    trade,
    yearsExperience,
    claimedSkillsList,
    identifiedSkills,
    workHistory,
    previousTraining,
    selfDeclarationNotes,
    frameworks,
  ]);

  return (
    <AppLayout
      title="Candidate profile and experience"
      subtitle="Record your practical work experience, upload supporting documents, and explore potential skills. Self-declared items remain clearly marked until an authorized assessor reviews evidence."
    >
      {loading ? (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 text-[14px] text-[#4B5565]">
          Loading your profile...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Main column */}
          <div className="lg:col-span-8 space-y-6">
            {message && (
              <div
                className={`p-3.5 rounded-[10px] border text-[13px] flex items-start gap-2 ${
                  message.type === 'success'
                    ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                    : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                }`}
              >
                {message.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                )}
                <span>{message.text}</span>
              </div>
            )}

            {/* Personal details */}
            <section className="bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[16px] font-medium text-[#111827]">Candidate details</h2>
                <EvidenceStageBadge stage="self_declared" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[13px] font-medium text-[#111827] mb-1">Full name</label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[14px]"
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-[#111827] mb-1">Phone (optional)</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. 98XXXXXX10"
                    className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[14px]"
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-[#111827] mb-1">Town / district</label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g. Visakhapatnam, AP"
                    className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[14px]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div>
                  <label className="block text-[13px] font-medium text-[#111827] mb-1">Primary trade</label>
                  <select
                    value={trade}
                    onChange={(e) => setTrade(e.target.value)}
                    className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[14px]"
                  >
                    {COMMON_TRADES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-[#111827] mb-1">
                    Total years of practical experience
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    step={0.5}
                    value={yearsExperience}
                    onChange={(e) => setYearsExperience(Number(e.target.value))}
                    className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[14px] tabular-nums"
                  />
                </div>
              </div>
            </section>

            {/* 5-Step Experience Wizard */}
            {wizardOpen && (
              <section className="bg-white rounded-[12px] border-2 border-[#1E40AF]/30 p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-[16px] font-medium text-[#111827]">
                    {editingEntryId ? 'Edit experience (5-step wizard)' : 'Add experience (5-step wizard)'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setWizardOpen(false)}
                    className="text-[13px] text-[#4B5565] hover:text-[#111827]"
                  >
                    Close
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {WIZARD_STEPS.map((label, idx) => (
                    <span
                      key={label}
                      className={`px-2.5 py-1 rounded-[6px] text-[12px] font-medium border ${
                        idx === wizardStep
                          ? 'bg-[#1E40AF] text-white border-[#1E40AF]'
                          : idx < wizardStep
                          ? 'bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]'
                          : 'bg-[#F5F7FA] text-[#6B7487] border-[#111827]/10'
                      }`}
                    >
                      {label}
                    </span>
                  ))}
                </div>

                {wizardStep === 0 && (
                  <div className="space-y-2">
                    <div className="text-[13px] font-medium text-[#111827]">How did you gain this experience?</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {(Object.keys(EXP_TYPE_LABELS) as NonNullable<WorkHistoryEntry['experience_type']>[]).map((t) => (
                        <label
                          key={t}
                          className={`p-3 rounded-[8px] border cursor-pointer flex items-center gap-2 text-[13px] ${
                            wType === t ? 'border-[#1E40AF] bg-[#EFF6FF]/60 font-medium' : 'border-[#111827]/12 bg-white'
                          }`}
                        >
                          <input type="radio" checked={wType === t} onChange={() => setWType(t)} />
                          <span>{EXP_TYPE_LABELS[t]}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                {wizardStep === 1 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[12px] font-medium text-[#111827] mb-1">Role / title *</label>
                      <input
                        type="text"
                        value={wRole}
                        onChange={(e) => setWRole(e.target.value)}
                        placeholder="e.g. Electrician's Assistant"
                        className="w-full h-9 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[12px] font-medium text-[#111827] mb-1">Workplace / contractor</label>
                      <input
                        type="text"
                        value={wOrg}
                        onChange={(e) => setWOrg(e.target.value)}
                        placeholder="e.g. Local Contractor / Self-employed"
                        className="w-full h-9 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[12px] font-medium text-[#111827] mb-1">Location</label>
                      <input
                        type="text"
                        value={wLoc}
                        onChange={(e) => setWLoc(e.target.value)}
                        className="w-full h-9 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[12px] font-medium text-[#111827] mb-1">Duration (months) *</label>
                      <input
                        type="number"
                        min={1}
                        max={600}
                        value={wMonths}
                        onChange={(e) => setWMonths(Number(e.target.value))}
                        className="w-full h-9 px-3 rounded-[8px] border border-[#111827]/15 text-[13px] tabular-nums"
                      />
                    </div>
                  </div>
                )}

                {wizardStep === 2 && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[12px] font-medium text-[#111827] mb-1">Activities performed *</label>
                      <textarea
                        rows={3}
                        value={wTasks}
                        onChange={(e) => setWTasks(e.target.value)}
                        placeholder="Describe practical tasks you performed regularly"
                        className="w-full p-2.5 rounded-[8px] border border-[#111827]/15 text-[13px]"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[12px] font-medium text-[#111827] mb-1">Tools / equipment used</label>
                        <input
                          type="text"
                          value={wTools}
                          onChange={(e) => setWTools(e.target.value)}
                          placeholder="e.g. Multimeter, insulated pliers"
                          className="w-full h-9 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]"
                        />
                      </div>
                      <div>
                        <label className="block text-[12px] font-medium text-[#111827] mb-1">Skills applied</label>
                        <input
                          type="text"
                          value={wSkills}
                          onChange={(e) => setWSkills(e.target.value)}
                          placeholder="e.g. MCB wiring, earthing check"
                          className="w-full h-9 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {wizardStep === 3 && (
                  <div className="space-y-3">
                    <p className="text-[13px] text-[#4B5565]">
                      Optionally attach a work letter, apprenticeship record, or photo (PDF/JPG/PNG/WEBP, max 5 MB). Uploaded files remain marked as Submitted (Unverified).
                    </p>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,.webp"
                      onChange={(e) => setWFile(e.target.files?.[0] || null)}
                      className="text-[13px]"
                    />
                    <input
                      type="text"
                      value={wFileDesc}
                      onChange={(e) => setWFileDesc(e.target.value)}
                      placeholder="Short description of this document (optional)"
                      className="w-full h-9 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]"
                    />
                  </div>
                )}

                {wizardStep === 4 && (
                  <div className="p-4 rounded-[8px] bg-[#F5F7FA] border border-[#111827]/10 text-[13px] space-y-1">
                    <div><strong className="text-[#111827]">Type:</strong> {EXP_TYPE_LABELS[wType]}</div>
                    <div><strong className="text-[#111827]">Role:</strong> {wRole} ({wMonths} months)</div>
                    <div><strong className="text-[#111827]">Workplace:</strong> {wOrg || 'Not specified'}</div>
                    <div><strong className="text-[#111827]">Activities:</strong> {wTasks}</div>
                    <div><strong className="text-[#111827]">Tools:</strong> {wTools || 'Not specified'}</div>
                    <div><strong className="text-[#111827]">Document:</strong> {wFile ? wFile.name : 'None'}</div>
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-[#111827]/10">
                  <button
                    type="button"
                    disabled={wizardStep === 0}
                    onClick={() => setWizardStep((s) => Math.max(0, s - 1))}
                    className="h-9 px-4 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#ECEFF4] disabled:opacity-50 text-[13px] font-medium"
                  >
                    Back
                  </button>
                  {wizardStep < WIZARD_STEPS.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => setWizardStep((s) => s + 1)}
                      className="h-9 px-4 rounded-[8px] bg-[#1E40AF] hover:bg-[#1E3A8A] text-white text-[13px] font-medium"
                    >
                      Save &amp; continue
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleWizardSubmit}
                      className="h-9 px-4 rounded-[8px] bg-[#1E40AF] hover:bg-[#1E3A8A] disabled:opacity-50 text-white text-[13px] font-medium"
                    >
                      {saving ? 'Saving...' : editingEntryId ? 'Save changes' : 'Add experience'}
                    </button>
                  )}
                </div>
              </section>
            )}

            {/* Work history list */}
            <section className="bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-[16px] font-medium text-[#111827]">Work history</h2>
                  <p className="text-[13px] text-[#4B5565]">
                    Use the 5-step wizard to add informal jobs, apprenticeships, or self-learning experience.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openNewWizard}
                  className="h-9 px-3 rounded-[8px] bg-[#1E40AF] hover:bg-[#1E3A8A] text-white text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors shrink-0"
                >
                  <Plus className="w-4 h-4" strokeWidth={1.5} />
                  <span>Add experience (5-step)</span>
                </button>
              </div>

              {workHistory.length === 0 ? (
                <div className="p-4 rounded-[8px] bg-[#F5F7FA] border border-dashed border-[#111827]/15 text-[13px] text-[#4B5565]">
                  No work history added yet. Click "Add experience (5-step)" to describe your on-the-job work.
                </div>
              ) : (
                <div className="space-y-3">
                  {workHistory.map((entry) => (
                    <div
                      key={entry.id}
                      className="p-4 rounded-[10px] border border-[#111827]/10 bg-[#F5F7FA] space-y-1.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="text-[14px] font-medium text-[#111827]">
                            {entry.role || 'Work entry'}
                          </div>
                          <div className="text-[12px] text-[#6B7487]">
                            {entry.experience_type ? `${EXP_TYPE_LABELS[entry.experience_type]} · ` : ''}
                            {entry.employer_or_context ? `${entry.employer_or_context} · ` : ''}
                            <span className="tabular-nums">{entry.duration_months} months</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditWizard(entry)}
                            className="h-7 px-2.5 rounded-[6px] border border-[#111827]/12 bg-white hover:bg-[#ECEFF4] text-[12px] text-[#111827] inline-flex items-center gap-1"
                          >
                            <Edit3 className="w-3.5 h-3.5" strokeWidth={1.5} />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteWorkEntry(entry)}
                            className="h-7 px-2 rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] inline-flex items-center"
                            title="Delete entry"
                          >
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                          </button>
                        </div>
                      </div>
                      <p className="text-[13px] text-[#4B5565]">{entry.tasks_performed}</p>
                      {entry.tools_used && (
                        <div className="text-[12px] text-[#6B7487]">
                          <strong className="font-medium text-[#4B5565]">Tools:</strong> {entry.tools_used}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Candidate Supporting Documents */}
            <section className="bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-[16px] font-medium text-[#111827]">My supporting documents</h2>
                  <p className="text-[13px] text-[#4B5565]">
                    Upload work letters, apprenticeship records, or photos (PDF/JPG/PNG/WEBP, max 5 MB). Uploaded files remain marked as Submitted (Unverified).
                  </p>
                </div>
              </div>

              <form onSubmit={handleStandaloneDocUpload} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                <div className="sm:col-span-3">
                  <label className="block text-[12px] font-medium text-[#111827] mb-1">Type</label>
                  <select
                    value={docType}
                    onChange={(e) => setDocType(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-[8px] border border-[#111827]/15 bg-white text-[13px]"
                  >
                    <option value="experience_document">Work letter</option>
                    <option value="apprenticeship_record">Apprenticeship</option>
                    <option value="work_photograph">Work photo</option>
                    <option value="supporting_document">Other document</option>
                  </select>
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-[12px] font-medium text-[#111827] mb-1">File</label>
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.webp"
                    onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                    className="w-full text-[12px]"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[12px] font-medium text-[#111827] mb-1">Note</label>
                  <input
                    type="text"
                    value={docDesc}
                    onChange={(e) => setDocDesc(e.target.value)}
                    placeholder="Short note"
                    className="w-full h-9 px-2.5 rounded-[8px] border border-[#111827]/15 text-[13px]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={!docFile || uploadingDoc}
                    className="w-full h-9 px-3 rounded-[8px] bg-[#111827] hover:bg-[#1F2937] disabled:opacity-50 text-white text-[13px] font-medium inline-flex items-center justify-center gap-1"
                  >
                    <Upload className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>{uploadingDoc ? '...' : 'Upload'}</span>
                  </button>
                </div>
              </form>

              {evidenceDocs.length > 0 && (
                <div className="divide-y divide-[#111827]/10 border border-[#111827]/10 rounded-[8px]">
                  {evidenceDocs.map((doc) => (
                    <div key={doc.id} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[13px]">
                      <div>
                        <span className="font-medium text-[#111827]">{doc.original_filename}</span>
                        <span className="ml-2 px-2 py-0.5 rounded-[6px] bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-[11px] font-medium">
                          {doc.verification_status === 'verified' ? 'Verified' : 'Submitted (Unverified)'}
                        </span>
                        {doc.description && <div className="text-[12px] text-[#6B7487]">{doc.description}</div>}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleDownloadDoc(doc)}
                          className="h-7 px-2.5 rounded-[6px] border border-[#111827]/12 bg-white hover:bg-[#ECEFF4] text-[12px] inline-flex items-center gap-1"
                        >
                          <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
                          <span>View</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteDoc(doc)}
                          className="h-7 px-2 rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
                        >
                          <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Candidate-Facing Local AI Skill Identification (6 Categories) */}
            <section className="bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-[16px] font-medium text-[#111827] flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-[#1E40AF]" strokeWidth={1.5} />
                    <span>Potential skills identified (local AI)</span>
                  </h2>
                  <p className="text-[13px] text-[#4B5565] mt-0.5">
                    Uses local Ollama to group potential skills into 6 categories from your experience. These are unverified suggestions — not verified competencies.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={runningAi}
                  onClick={handleIdentifySkills}
                  className="h-9 px-3.5 rounded-[8px] bg-[#1E40AF] hover:bg-[#1E3A8A] disabled:opacity-50 text-white text-[13px] font-medium inline-flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${runningAi ? 'animate-spin' : ''}`} strokeWidth={1.5} />
                  <span>{runningAi ? 'Identifying...' : 'Identify / Refresh skills'}</span>
                </button>
              </div>

              {hasStaleSkills && (
                <div className="p-3 rounded-[8px] bg-[#FFFBEB] border border-[#FDE68A] text-[12px] text-[#92400E] flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                  <span>Your experience changed since these skills were generated. Click "Identify / Refresh skills" to update them.</span>
                </div>
              )}

              {identifiedSkills.length === 0 ? (
                <div className="p-4 rounded-[8px] bg-[#F5F7FA] text-[13px] text-[#4B5565]">
                  No potential skills identified yet. Add work experience above, then click "Identify / Refresh skills" (requires local Ollama &amp; <code>npm run ai:server</code>).
                </div>
              ) : (
                <div className="space-y-4">
                  {Object.entries(groupedSkills).map(([category, items]) => (
                    <div key={category} className="space-y-2">
                      <div className="text-[13px] font-medium text-[#111827]">
                        {category} ({items.length})
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {items.map((sk) => (
                          <div key={sk.id} className="p-3.5 rounded-[8px] bg-[#F5F7FA] border border-[#111827]/10 space-y-1.5 text-[13px]">
                            <div className="flex items-center justify-between gap-2">
                              <strong className="font-medium text-[#111827]">{sk.skill_name}</strong>
                              <span className="px-2 py-0.5 rounded-[6px] bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-[11px] font-medium">
                                Potential skill
                              </span>
                            </div>
                            <p className="text-[12px] text-[#4B5565]">{sk.description}</p>
                            {sk.reason && (
                              <div className="text-[11px] text-[#6B7487]">Why: {sk.reason}</div>
                            )}
                            <div className="flex gap-1.5 pt-1">
                              <button
                                type="button"
                                onClick={() => void handleSkillFeedback(sk.id, 'accurate')}
                                className={`h-7 px-2.5 rounded-[6px] text-[11px] font-medium inline-flex items-center gap-1 border ${
                                  sk.candidate_feedback === 'accurate'
                                    ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                                    : 'bg-white border-[#111827]/12 text-[#4B5565]'
                                }`}
                              >
                                <ThumbsUp className="w-3 h-3" strokeWidth={1.5} />
                                <span>Accurate</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleSkillFeedback(sk.id, 'needs_correction')}
                                className={`h-7 px-2.5 rounded-[6px] text-[11px] font-medium inline-flex items-center gap-1 border ${
                                  sk.candidate_feedback === 'needs_correction'
                                    ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                                    : 'bg-white border-[#111827]/12 text-[#4B5565]'
                                }`}
                              >
                                <AlertCircle className="w-3 h-3" strokeWidth={1.5} />
                                <span>Needs correction</span>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Claimed skills & self-declaration */}
            <section className="bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[16px] font-medium text-[#111827]">
                  Claimed skills and self-declaration
                </h2>
                <EvidenceStageBadge stage="self_declared" />
              </div>

              <div>
                <label className="block text-[13px] font-medium text-[#111827] mb-1">
                  Claimed skills (comma-separated)
                </label>
                <input
                  type="text"
                  value={claimedSkillsText}
                  onChange={(e) => setClaimedSkillsText(e.target.value)}
                  placeholder="e.g. single-phase wiring, MCB distribution board, earthing check, multimeter testing"
                  className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[14px]"
                />
              </div>

              <div>
                <label className="block text-[13px] font-medium text-[#111827] mb-1">
                  Previous workshops, apprenticeships, or informal training
                </label>
                <textarea
                  rows={2}
                  value={previousTraining}
                  onChange={(e) => setPreviousTraining(e.target.value)}
                  className="w-full p-3 rounded-[8px] border border-[#111827]/15 text-[14px]"
                />
              </div>

              <div>
                <label className="block text-[13px] font-medium text-[#111827] mb-1">
                  Self-declaration statement
                </label>
                <textarea
                  rows={2}
                  value={selfDeclarationNotes}
                  onChange={(e) => setSelfDeclarationNotes(e.target.value)}
                  className="w-full p-3 rounded-[8px] border border-[#111827]/15 text-[14px]"
                />
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[#111827]/10">
                <div className="text-[12px] text-[#6B7487]">
                  {submitted
                    ? `Submitted${submittedAt ? ` on ${new Date(submittedAt).toLocaleDateString()}` : ''}.`
                    : 'Save a draft or submit your self-declaration for assessor review.'}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSave(false)}
                    className="h-9 px-4 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#ECEFF4] text-[14px] font-medium"
                  >
                    Save draft
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSave(true)}
                    className="h-9 px-4 rounded-[8px] bg-[#1E40AF] hover:bg-[#1E3A8A] text-white text-[14px] font-medium"
                  >
                    {saving ? 'Saving...' : 'Submit self-declaration'}
                  </button>
                </div>
              </div>
            </section>
          </div>

          {/* Right rail: Preliminary Qualification Matches & Assessments */}
          <aside className="lg:col-span-4 space-y-6">
            {/* Preliminary Qualification Suggestions */}
            <section className="bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-3">
              <h2 className="text-[16px] font-medium text-[#111827]">Preliminary qualification matches</h2>
              <p className="text-[12px] text-[#4B5565]">
                Transparent rule-based suggestions across {frameworks.length} trade frameworks (not verified eligibility or certification).
              </p>

              {preliminaryMatches.noSuitableMatch ? (
                <div className="p-3.5 rounded-[8px] bg-[#F5F7FA] text-[13px] text-[#4B5565]">
                  {preliminaryMatches.uncertaintyNote}
                </div>
              ) : (
                <div className="space-y-3">
                  {preliminaryMatches.suggestions.slice(0, 3).map((s) => (
                    <div key={s.framework.id} className="p-3.5 rounded-[10px] bg-[#F5F7FA] border border-[#111827]/10 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-[13px] font-medium text-[#111827]">{s.framework.title}</div>
                        <span className="font-mono text-[12px] font-medium text-[#1E40AF] shrink-0">
                          {s.score}%
                        </span>
                      </div>
                      <FrameworkSourceBadge
                        isVerified={s.framework.is_verified}
                        label={s.framework.source_status_label}
                      />
                      <div className="text-[12px] text-[#4B5565]">{s.reasons[0]}</div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Assessments */}
            <section className="bg-white rounded-[12px] border border-[#111827]/10 p-6">
              <h2 className="text-[16px] font-medium text-[#111827]">Your assessments</h2>
              <p className="text-[13px] text-[#4B5565] mt-1">
                Only assessments shared or signed off by your assigned assessor display detailed decisions.
              </p>

              {assessments.length === 0 ? (
                <div className="mt-4 p-4 rounded-[8px] bg-[#F5F7FA] border border-[#111827]/10 text-[13px] text-[#4B5565]">
                  No assessment has started yet. Once you submit your profile, an administrator will assign an approved assessor.
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {assessments.map((a) => (
                    <div
                      key={a.id}
                      className="p-4 rounded-[10px] border border-[#111827]/10 bg-[#F5F7FA] space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-[14px] font-medium text-[#111827]">
                          {a.framework?.title || 'Qualification assessment'}
                        </div>
                        <AssessmentStatusBadge status={a.status} />
                      </div>
                      {(a.visible_to_candidate || a.signed_off) && (
                        <Link
                          to={`/profile/${a.id}`}
                          className="mt-2 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#1E40AF] hover:underline"
                        >
                          <FileText className="w-4 h-4" strokeWidth={1.5} />
                          <span>View competency profile</span>
                        </Link>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </aside>
        </div>
      )}

      {showSubmitPopup && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="submit-confirmation-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setShowSubmitPopup(false)}
        >
          <div
            className="w-full max-w-md rounded-[12px] border border-[#111827]/10 bg-white p-6 shadow-lg space-y-4 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#F0FDF4] border border-[#BBF7D0]">
              <CheckCircle2 className="h-6 w-6 text-[#15803D]" strokeWidth={1.75} />
            </div>
            <div className="space-y-1.5">
              <h2
                id="submit-confirmation-title"
                className="text-[18px] font-medium text-[#111827]"
              >
                Submitted
              </h2>
              <p className="text-[14px] text-[#4B5565]">
                Your details have been submitted. You will be notified in a short time.
              </p>
            </div>
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowSubmitPopup(false)}
                className="h-10 w-full rounded-[8px] bg-[#1E40AF] hover:bg-[#1E3A8A] text-white text-[14px] font-medium"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
