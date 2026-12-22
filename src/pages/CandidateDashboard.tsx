import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Trash2, CheckCircle2, FileText, AlertCircle } from 'lucide-react';
import { AppLayout } from '../components/Layout';
import {
  AssessmentStatusBadge,
  EvidenceStageBadge,
  FrameworkSourceBadge,
} from '../components/StatusBadges';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import type {
  Assessment,
  CandidateProfile,
  QualificationFramework,
  WorkHistoryEntry,
} from '../types/database';

interface AssessmentWithFramework extends Assessment {
  framework?: QualificationFramework;
}

const COMMON_TRADES = [
  'Electrician',
  'Plumber',
  'Carpenter',
  'Welder',
  'AC & Refrigeration Technician',
  'Solar PV Installer',
  'Other',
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
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadData = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    try {
      const [{ data: cp }, { data: assessRows }] = await Promise.all([
        supabase.from('candidate_profiles').select('*').eq('user_id', userId).maybeSingle(),
        supabase
          .from('assessments')
          .select('*, framework:qualification_frameworks!assessments_framework_id_fkey(*)')
          .eq('candidate_id', userId)
          .order('created_at', { ascending: false }),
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

      if (assessRows) {
        setAssessments(assessRows as unknown as AssessmentWithFramework[]);
      }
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
    loadData();
  }, [profile, loadData]);

  const addWorkEntry = () => {
    setWorkHistory((prev) => [
      ...prev,
      {
        id: `wh-${Date.now()}`,
        role: '',
        employer_or_context: '',
        location: '',
        duration_months: 12,
        tasks_performed: '',
      },
    ]);
  };

  const updateWorkEntry = (id: string, patch: Partial<WorkHistoryEntry>) => {
    setWorkHistory((prev) => prev.map((w) => (w.id === id ? { ...w, ...patch } : w)));
  };

  const removeWorkEntry = (id: string) => {
    setWorkHistory((prev) => prev.filter((w) => w.id !== id));
  };

  const handleSave = async (submitDeclaration: boolean) => {
    if (!userId) return;
    setSaving(true);
    setMessage(null);
    try {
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
          work_history: workHistory,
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
      await refreshProfile();
      setMessage({
        type: 'success',
        text: submitDeclaration
          ? 'Self-declaration submitted. An admin can now assign you to an approved assessor.'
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

  const claimedSkillsList = claimedSkillsText
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <AppLayout
      title="Candidate profile and self-declaration"
      subtitle="Record your practical work experience and claimed skills. Self-declared items remain clearly marked until an authorized assessor reviews evidence."
    >
      {loading ? (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 text-[14px] text-[#4B5565]">
          Loading your profile...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Main form */}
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
                <h2 className="text-[16px] font-medium text-[#111827]">Worker details</h2>
                <EvidenceStageBadge stage="self_declared" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[13px] font-medium text-[#111827] mb-1">
                    Full name
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[14px]"
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-[#111827] mb-1">
                    Phone (optional)
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. 98XXXXXX10"
                    className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[14px]"
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-[#111827] mb-1">
                    Town / district
                  </label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g. Pune, Maharashtra"
                    className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[14px]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div>
                  <label className="block text-[13px] font-medium text-[#111827] mb-1">
                    Primary trade
                  </label>
                  <select
                    value={trade}
                    onChange={(e) => setTrade(e.target.value)}
                    className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[14px]"
                  >
                    {COMMON_TRADES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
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

            {/* Work history */}
            <section className="bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-[16px] font-medium text-[#111827]">Work history</h2>
                  <p className="text-[13px] text-[#4B5565]">
                    List informal jobs, apprenticeships, or contractor work and the tasks you handled.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addWorkEntry}
                  className="h-9 px-3 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#ECEFF4] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors shrink-0"
                >
                  <Plus className="w-4 h-4 text-[#4B5565]" strokeWidth={1.5} />
                  <span>Add work entry</span>
                </button>
              </div>

              {workHistory.length === 0 ? (
                <div className="p-4 rounded-[8px] bg-[#F5F7FA] border border-dashed border-[#111827]/15 text-[13px] text-[#4B5565]">
                  No work history added yet. Click "Add work entry" to describe your on-the-job experience.
                </div>
              ) : (
                <div className="space-y-4">
                  {workHistory.map((entry, idx) => (
                    <div
                      key={entry.id}
                      className="p-4 rounded-[10px] border border-[#111827]/10 bg-[#F5F7FA] space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[12px] text-[#6B7487]">
                          Experience #{idx + 1} · Self-declared
                        </span>
                        <button
                          type="button"
                          onClick={() => removeWorkEntry(entry.id)}
                          className="text-[#6B7487] hover:text-[#B91C1C] p-1"
                          title="Remove entry"
                        >
                          <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input
                          type="text"
                          value={entry.role}
                          onChange={(e) => updateWorkEntry(entry.id, { role: e.target.value })}
                          placeholder="Role (e.g. Electrician's Assistant)"
                          className="h-9 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[13px]"
                        />
                        <input
                          type="text"
                          value={entry.employer_or_context}
                          onChange={(e) =>
                            updateWorkEntry(entry.id, { employer_or_context: e.target.value })
                          }
                          placeholder="Shop / contractor / self-employed"
                          className="h-9 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[13px]"
                        />
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={1}
                            max={600}
                            value={entry.duration_months}
                            onChange={(e) =>
                              updateWorkEntry(entry.id, {
                                duration_months: Number(e.target.value),
                              })
                            }
                            className="w-24 h-9 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[13px] tabular-nums"
                          />
                          <span className="text-[12px] text-[#6B7487]">months</span>
                        </div>
                      </div>

                      <textarea
                        rows={2}
                        value={entry.tasks_performed}
                        onChange={(e) =>
                          updateWorkEntry(entry.id, { tasks_performed: e.target.value })
                        }
                        placeholder="Tasks performed (e.g. domestic wiring, MCB/RCCB installation, fault finding with multimeter, earthing checks)"
                        className="w-full p-3 rounded-[8px] border border-[#111827]/15 bg-white text-[13px]"
                      />
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Claimed skills & training */}
            <section className="bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[16px] font-medium text-[#111827]">
                  Claimed skills and previous training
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
                  placeholder="e.g. single-phase wiring, MCB distribution board, earthing check, multimeter testing, inverter connection"
                  className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[14px]"
                />
                {claimedSkillsList.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {claimedSkillsList.map((skill) => (
                      <span
                        key={skill}
                        className="px-2 py-0.5 rounded-[6px] bg-[#F5F7FA] border border-[#111827]/10 text-[12px] text-[#4B5565]"
                      >
                        {skill} · Self-declared
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[13px] font-medium text-[#111827] mb-1">
                  Previous workshops, apprenticeships, or informal training
                </label>
                <textarea
                  rows={2}
                  value={previousTraining}
                  onChange={(e) => setPreviousTraining(e.target.value)}
                  placeholder="Describe any short courses, mentorship, or hands-on training"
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
                  placeholder="Confirm what tasks you perform independently and what areas you want assessed"
                  className="w-full p-3 rounded-[8px] border border-[#111827]/15 text-[14px]"
                />
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[#111827]/10">
                <div className="text-[12px] text-[#6B7487]">
                  {submitted
                    ? `Self-declaration submitted${
                        submittedAt ? ` on ${new Date(submittedAt).toLocaleDateString()}` : ''
                      }. You can still update details before final sign-off.`
                    : 'Not yet submitted. Save a draft or submit your self-declaration for assessor review.'}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSave(false)}
                    className="h-9 px-4 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#ECEFF4] text-[14px] font-medium transition-colors"
                  >
                    Save draft
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSave(true)}
                    className="h-9 px-4 rounded-[8px] bg-[#1E40AF] hover:bg-[#1E3A8A] text-white text-[14px] font-medium transition-colors"
                  >
                    {saving ? 'Saving...' : 'Submit self-declaration'}
                  </button>
                </div>
              </div>
            </section>
          </div>

          {/* Right rail: Assessment status & permitted results */}
          <aside className="lg:col-span-4 space-y-6">
            <section className="bg-white rounded-[12px] border border-[#111827]/10 p-6">
              <h2 className="text-[16px] font-medium text-[#111827]">Your assessments</h2>
              <p className="text-[13px] text-[#4B5565] mt-1">
                Only assessments shared or signed off by your assigned assessor display detailed competency decisions.
              </p>

              {assessments.length === 0 ? (
                <div className="mt-4 p-4 rounded-[8px] bg-[#F5F7FA] border border-[#111827]/10 text-[13px] text-[#4B5565]">
                  No assessment has started yet. Once you submit your self-declaration, an administrator will assign an approved assessor.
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

                      {a.framework && (
                        <div>
                          <FrameworkSourceBadge
                            isVerified={a.framework.is_verified}
                            label={a.framework.source_status_label}
                          />
                        </div>
                      )}

                      <div className="text-[12px] text-[#6B7487]">
                        {a.signed_off
                          ? `Signed off by assessor on ${
                              a.signed_off_at
                                ? new Date(a.signed_off_at).toLocaleDateString()
                                : 'record'
                            }`
                          : 'Assessment in progress with your assigned assessor.'}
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

            <section className="bg-white rounded-[12px] border border-[#111827]/10 p-5 text-[13px] text-[#4B5565] space-y-2">
              <div className="font-medium text-[#111827]">How skill labels work</div>
              <div className="flex items-center gap-2">
                <EvidenceStageBadge stage="self_declared" />
                <span>Entered by you, not yet verified</span>
              </div>
              <div className="flex items-center gap-2">
                <EvidenceStageBadge stage="evidence_collected" />
                <span>Practical checklist or notes recorded</span>
              </div>
              <div className="flex items-center gap-2">
                <EvidenceStageBadge stage="assessed_by_human" />
                <span>Reviewed and decided by an assessor</span>
              </div>
            </section>
          </aside>
        </div>
      )}
    </AppLayout>
  );
}
