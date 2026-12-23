import { useState } from 'react';
import {
  Sparkles,
  RefreshCw,
  AlertTriangle,
  ThumbsUp,
  AlertCircle,
  CheckCircle2,
  Compass,
  MessageSquare,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { runAiSkillIdentification, runSemanticQualificationMatching } from '../../services/api';
import type {
  AwardingBody,
  CandidateIdentifiedSkill,
  CompetencyGap,
  ExtendedQualificationFramework,
  QualificationMatch,
} from '../../types/platform';

const CLASS_STYLE: Record<string, { label: string; cls: string }> = {
  potential_match: { label: 'Potential Match', cls: 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]' },
  partial_match: { label: 'Partial Match', cls: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]' },
  unmatched: { label: 'Unmatched', cls: 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]' },
  requires_human_review: { label: 'Requires Human Review', cls: 'bg-[#EFF6FF] text-[#1D5FA7] border-[#BFDBFE]' },
  assessor_verified: { label: 'Assessor Verified', cls: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]' },
};

const GAP_STYLE: Record<string, { label: string; cls: string }> = {
  awaiting_human_verification: {
    label: 'Awaiting human assessor verification',
    cls: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
  },
  missing_evidence: {
    label: 'Missing supporting evidence',
    cls: 'bg-[#EFF6FF] text-[#1D5FA7] border-[#BFDBFE]',
  },
  partial_match: {
    label: 'Partially matched',
    cls: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]',
  },
  not_yet_demonstrated: {
    label: 'Not yet demonstrated',
    cls: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]',
  },
  unmatched: {
    label: 'Unmatched',
    cls: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
  },
};

function getSourceBadge(fw: ExtendedQualificationFramework | undefined) {
  if (!fw) return { label: 'Illustrative demo criteria', cls: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]' };
  if (fw.verification_status === 'ab_verified') {
    return { label: 'Verified Awarding Body qualification', cls: 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]' };
  }
  if (fw.verification_status === 'public_reference_verified' || fw.is_verified) {
    return {
      label: fw.source_status_label || 'Public NQR/SSC catalog reference (rubric illustrative)',
      cls: 'bg-[#EFF6FF] text-[#1D5FA7] border-[#BFDBFE]',
    };
  }
  return {
    label: 'Illustrative demo criteria (not official)',
    cls: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]',
  };
}

export function CandidateSkillsSection({
  userId,
  skills,
  onReload,
  onBanner,
}: {
  userId: string;
  skills: CandidateIdentifiedSkill[];
  onReload: () => Promise<void>;
  onBanner: (b: { type: 'success' | 'error' | 'info'; text: string } | null) => void;
}) {
  const [running, setRunning] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [openCommentId, setOpenCommentId] = useState<string | null>(null);
  const hasStale = skills.some((s) => s.is_stale);

  const handleRun = async () => {
    setRunning(true);
    onBanner(null);
    try {
      const res = await runAiSkillIdentification({ auto_match: true });
      await onReload();
      onBanner({
        type: 'success',
        text: `Ollama (${res.model}) extracted ${res.skills?.length || 0} unique potential skill(s) in ${Math.round((res.duration_ms || 0) / 1000)}s and updated trade-specific qualification matches.`,
      });
    } catch (err) {
      onBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Local Ollama skill identification failed.',
      });
    } finally {
      setRunning(false);
    }
  };

  const handleFeedback = async (
    sk: CandidateIdentifiedSkill,
    feedback: 'accurate' | 'needs_correction',
    comment?: string
  ) => {
    setSavingId(sk.id);
    onBanner(null);
    try {
      const nextComment =
        feedback === 'accurate'
          ? ''
          : comment !== undefined
          ? comment.trim()
          : (commentDrafts[sk.id] ?? sk.candidate_feedback_comment ?? '').trim();

      const { error } = await supabase
        .from('candidate_identified_skills')
        .update({
          candidate_feedback: feedback,
          candidate_feedback_comment: nextComment,
        })
        .eq('id', sk.id)
        .eq('user_id', userId);
      if (error) throw error;

      if (feedback === 'needs_correction' && comment === undefined) {
        setOpenCommentId(sk.id);
        setCommentDrafts((prev) => ({
          ...prev,
          [sk.id]: prev[sk.id] ?? sk.candidate_feedback_comment ?? '',
        }));
      } else {
        setOpenCommentId(null);
      }

      await onReload();
      onBanner({
        type: 'success',
        text:
          feedback === 'accurate'
            ? `Marked "${sk.skill_name}" as accurate.`
            : comment !== undefined
            ? `Saved your correction note for "${sk.skill_name}".`
            : `Marked "${sk.skill_name}" as needing correction. You can add a short comment below.`,
      });
    } catch (err) {
      onBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not save skill feedback.',
      });
    } finally {
      setSavingId(null);
    }
  };

  const grouped = skills.reduce<Record<string, CandidateIdentifiedSkill[]>>((acc, s) => {
    (acc[s.category] ||= []).push(s);
    return acc;
  }, {});

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <h2 className="text-[16px] font-medium text-[#111827] flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#1D5FA7]" strokeWidth={1.5} />
            <span>AI-Identified Potential Skills (Ollama Gemma4:26B)</span>
          </h2>
          <p className="text-[13px] text-[#475569] leading-relaxed">
            Reads your submitted experience locally using Ollama <code className="font-mono text-[12px] bg-[#F4F6F9] px-1 rounded">gemma4:26b</code> and extracts potential skills directly from your statements. These are <strong>AI-identified potential skills only</strong> — never assessor-verified competencies.
          </p>
        </div>
        <button
          type="button"
          disabled={running}
          onClick={handleRun}
          className="h-10 px-4 rounded-[8px] bg-[#1D5FA7] hover:bg-[#164A85] disabled:opacity-50 text-white text-[13px] font-medium inline-flex items-center gap-1.5"
        >
          <RefreshCw className={`w-4 h-4 ${running ? 'animate-spin' : ''}`} strokeWidth={1.5} />
          <span>{running ? 'Running Ollama Gemma4:26B...' : 'Identify / Refresh Skills'}</span>
        </button>
      </div>

      {hasStale && (
        <div className="p-3.5 rounded-[10px] bg-[#FFFBEB] border border-[#FDE68A] text-[13px] text-[#92400E] flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
          <span>Your experience changed since these potential skills were generated. Click &ldquo;Identify / Refresh Skills&rdquo; to update them.</span>
        </div>
      )}

      {skills.length === 0 ? (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 p-8 text-center text-[14px] text-[#475569]">
          No potential skills extracted yet. Submit at least one experience record, then click <strong>Identify / Refresh Skills</strong>.
        </div>
      ) : (
        <div className="space-y-5">
          {Object.entries(grouped).map(([category, items]) => (
            <div key={category} className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-3">
              <div className="text-[14px] font-medium text-[#0B2545]">{category} ({items.length})</div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {items.map((sk) => {
                  const isEditingComment = openCommentId === sk.id;
                  const sourceQuote = sk.source_excerpt || sk.related_activity;
                  return (
                    <div key={sk.id} className="p-4 rounded-[10px] bg-[#F4F6F9] border border-[#111827]/10 space-y-2 text-[13px]">
                      <div className="flex items-start justify-between gap-2">
                        <strong className="font-medium text-[#111827]">{sk.skill_name}</strong>
                        <span className="px-2 py-0.5 rounded-[6px] bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-[11px] font-medium shrink-0">
                          {sk.assessor_review_status === 'verified' ? 'Assessor verified' : 'AI potential skill'}
                        </span>
                      </div>
                      <p className="text-[12px] text-[#475569] leading-relaxed">{sk.description}</p>
                      {sourceQuote && (
                        <div className="text-[12px] text-[#334155] bg-white/70 px-2.5 py-1.5 rounded-[6px] border border-[#111827]/8">
                          <strong>Original statement:</strong> &ldquo;{sourceQuote}&rdquo;
                        </div>
                      )}
                      <div className="text-[11px] text-[#64748B]">
                        <strong>Why:</strong> {sk.reason} · <span className="font-mono">{sk.model_name}</span>
                      </div>
                      {sk.candidate_feedback_comment && !isEditingComment && (
                        <div className="text-[12px] text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] px-2.5 py-1.5 rounded-[6px]">
                          <strong>Your correction note:</strong> {sk.candidate_feedback_comment}
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={savingId === sk.id}
                          onClick={() => handleFeedback(sk, 'accurate')}
                          className={`h-7 px-2.5 rounded-[6px] text-[11px] font-medium border inline-flex items-center gap-1 ${
                            sk.candidate_feedback === 'accurate'
                              ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                              : 'bg-white border-[#111827]/12 text-[#475569] hover:text-[#111827]'
                          }`}
                        >
                          <ThumbsUp className="w-3 h-3" strokeWidth={1.5} />
                          <span>Accurate</span>
                        </button>
                        <button
                          type="button"
                          disabled={savingId === sk.id}
                          onClick={() => handleFeedback(sk, 'needs_correction')}
                          className={`h-7 px-2.5 rounded-[6px] text-[11px] font-medium border inline-flex items-center gap-1 ${
                            sk.candidate_feedback === 'needs_correction'
                              ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                              : 'bg-white border-[#111827]/12 text-[#475569] hover:text-[#111827]'
                          }`}
                        >
                          <AlertCircle className="w-3 h-3" strokeWidth={1.5} />
                          <span>Needs correction</span>
                        </button>
                        {sk.candidate_feedback === 'needs_correction' && !isEditingComment && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenCommentId(sk.id);
                              setCommentDrafts((prev) => ({
                                ...prev,
                                [sk.id]: sk.candidate_feedback_comment || '',
                              }));
                            }}
                            className="h-7 px-2 rounded-[6px] text-[11px] text-[#1D5FA7] hover:underline inline-flex items-center gap-1"
                          >
                            <MessageSquare className="w-3 h-3" strokeWidth={1.5} />
                            <span>{sk.candidate_feedback_comment ? 'Edit comment' : 'Add comment'}</span>
                          </button>
                        )}
                      </div>
                      {isEditingComment && (
                        <div className="pt-1 space-y-1.5">
                          <textarea
                            rows={2}
                            value={commentDrafts[sk.id] ?? ''}
                            onChange={(e) =>
                              setCommentDrafts((prev) => ({ ...prev, [sk.id]: e.target.value }))
                            }
                            placeholder="Explain what should be corrected (e.g. I only assisted with this, or the wording is inaccurate)..."
                            className="w-full p-2 rounded-[6px] border border-[#111827]/15 bg-white text-[12px]"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={savingId === sk.id}
                              onClick={() =>
                                handleFeedback(sk, 'needs_correction', commentDrafts[sk.id] ?? '')
                              }
                              className="h-7 px-3 rounded-[6px] bg-[#0B2545] text-white text-[11px] font-medium"
                            >
                              {savingId === sk.id ? 'Saving...' : 'Save correction note'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setOpenCommentId(null)}
                              className="h-7 px-2.5 rounded-[6px] border border-[#111827]/15 bg-white text-[11px] text-[#475569]"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function CandidateQualificationsSection({
  matches,
  frameworks,
  awardingBodies,
  onReload,
  onBanner,
}: {
  matches: QualificationMatch[];
  frameworks: ExtendedQualificationFramework[];
  awardingBodies: AwardingBody[];
  onReload: () => Promise<void>;
  onBanner: (b: { type: 'success' | 'error' | 'info'; text: string } | null) => void;
}) {
  const [running, setRunning] = useState(false);
  const fwMap = new Map(frameworks.map((f) => [f.id, f]));
  const abMap = new Map(awardingBodies.map((a) => [a.id, a]));

  const handleRunMatching = async () => {
    setRunning(true);
    onBanner(null);
    try {
      const res = await runSemanticQualificationMatching();
      await onReload();
      onBanner({
        type: 'success',
        text: `MiniLM (${res.embedding_model}) + Python Matching Engine evaluated ${res.matches?.length || 0} trade-relevant qualification(s) and logged ${res.gaps_count || 0} competency gap item(s).`,
      });
    } catch (err) {
      onBanner({ type: 'error', text: err instanceof Error ? err.message : 'Qualification matching failed.' });
    } finally {
      setRunning(false);
    }
  };

  // Separate public/verified qualifications from illustrative demo qualifications
  const verifiedMatches = matches.filter((m) => {
    const fw = fwMap.get(m.framework_id);
    return fw && (fw.is_verified || fw.verification_status === 'public_reference_verified' || fw.verification_status === 'ab_verified');
  });
  const demoMatches = matches.filter((m) => !verifiedMatches.includes(m));

  const renderMatchCard = (m: QualificationMatch) => {
    const fw = fwMap.get(m.framework_id);
    const ab = fw?.awarding_body_id ? abMap.get(fw.awarding_body_id) : null;
    const st = CLASS_STYLE[m.classification] || CLASS_STYLE.unmatched;
    const srcBadge = getSourceBadge(fw);

    return (
      <div key={m.id} className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[16px] font-medium text-[#111827]">{fw?.title || 'Qualification'}</h3>
              <span className={`px-2.5 py-0.5 rounded-[6px] text-[11px] font-medium border ${st.cls}`}>{st.label}</span>
              <span className={`px-2 py-0.5 rounded-[6px] text-[11px] font-medium border ${srcBadge.cls}`}>
                {srcBadge.label}
              </span>
              {m.is_stale && (
                <span className="px-2 py-0.5 rounded-[6px] bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A] text-[11px]">
                  Outdated — re-run matching
                </span>
              )}
            </div>
            <div className="text-[12px] text-[#64748B] mt-1 font-mono tabular-nums">
              {fw?.qualification_code ? `QP: ${fw.qualification_code}` : 'Demo / No official QP code'}
              {fw?.level_label ? ` · ${fw.level_label}` : ''}
              {fw?.sector ? ` · ${fw.sector}` : ''}
              {fw?.framework_version ? ` · v${fw.framework_version}` : ''}
            </div>
            {ab && <div className="text-[12px] text-[#475569] mt-0.5">Awarding Body Reference: {ab.name}</div>}
          </div>
          <div className="text-right">
            <div className="text-[22px] font-medium text-[#0B2545] tabular-nums">
              {Math.round(Number(m.overall_score) * 100)}%
            </div>
            <div className="text-[11px] text-[#64748B]">Preliminary alignment</div>
          </div>
        </div>

        <p className="text-[12px] text-[#475569] bg-[#F8FAFC] p-3 rounded-[8px] border border-[#111827]/8">
          {m.explanation}
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {(m.competency_breakdown || []).map((c) => {
            const cst = CLASS_STYLE[c.classification] || CLASS_STYLE.unmatched;
            return (
              <div key={c.competency_id} className="p-3 rounded-[8px] bg-[#F4F6F9] border border-[#111827]/10 text-[12px] space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-medium text-[#111827]">
                    <span className="font-mono text-[#64748B] mr-1">{c.competency_code}</span>
                    {c.competency_title}
                  </span>
                  <span className={`px-2 py-0.5 rounded-[5px] text-[10px] font-medium border shrink-0 ${cst.cls}`}>
                    {cst.label} ({Math.round(c.combined_score * 100)}%)
                  </span>
                </div>
                <div className="text-[#475569]">{c.explanation}</div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <h2 className="text-[16px] font-medium text-[#111827] flex items-center gap-2">
            <Compass className="w-4 h-4 text-[#1D5FA7]" strokeWidth={1.5} />
            <span>Qualification Options (Hugging Face MiniLM + Python Matching Engine)</span>
          </h2>
          <p className="text-[13px] text-[#475569] leading-relaxed">
            Filters qualifications to your primary trade and compares each of your potential skills against individual competency requirements. Scores are the average of per-competency alignment (semantic similarity + competency keyword alignment + trade alignment) — <strong>preliminary advisory suggestions only, never assessment marks or certification eligibility</strong>.
          </p>
        </div>
        <button
          type="button"
          disabled={running}
          onClick={handleRunMatching}
          className="h-10 px-4 rounded-[8px] bg-[#1D5FA7] hover:bg-[#164A85] disabled:opacity-50 text-white text-[13px] font-medium inline-flex items-center gap-1.5"
        >
          <RefreshCw className={`w-4 h-4 ${running ? 'animate-spin' : ''}`} strokeWidth={1.5} />
          <span>{running ? 'Computing MiniLM Matches...' : 'Run Semantic Matching'}</span>
        </button>
      </div>

      {matches.length === 0 ? (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 p-8 text-center text-[14px] text-[#475569]">
          No trade-relevant qualification matches computed yet. Click <strong>Run Semantic Matching</strong> above after submitting experience.
        </div>
      ) : (
        <div className="space-y-6">
          {verifiedMatches.length > 0 && (
            <div className="space-y-3">
              <div className="text-[13px] font-medium text-[#0B2545]">
                Public NQR / Verified Qualification References ({verifiedMatches.length})
              </div>
              {verifiedMatches.map(renderMatchCard)}
            </div>
          )}
          {demoMatches.length > 0 && (
            <div className="space-y-3">
              <div className="text-[13px] font-medium text-[#92400E]">
                Illustrative Demo Qualifications — Prototype Exploration Only ({demoMatches.length})
              </div>
              {demoMatches.map(renderMatchCard)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function CandidateGapsSection({
  gaps,
  frameworks,
}: {
  gaps: CompetencyGap[];
  frameworks: ExtendedQualificationFramework[];
}) {
  const fwMap = new Map(frameworks.map((f) => [f.id, f]));

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6">
        <h2 className="text-[16px] font-medium text-[#111827]">Skills Yet to Be Demonstrated (Competency Gaps)</h2>
        <p className="text-[13px] text-[#475569] mt-1">
          Generated strictly from your primary trade&apos;s relevant qualification pathway, checking both your AI-identified skills and uploaded supporting documents.
        </p>
      </div>

      {gaps.length === 0 ? (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 p-8 text-center text-[14px] text-[#475569]">
          No competency gaps generated yet. Run <strong>Qualification Options → Run Semantic Matching</strong> first.
        </div>
      ) : (
        <div className="space-y-3">
          {gaps.map((g) => {
            const fw = fwMap.get(g.framework_id);
            const gst = GAP_STYLE[g.gap_status] || GAP_STYLE.unmatched;
            const srcBadge = getSourceBadge(fw);
            return (
              <div key={g.id} className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-2.5 text-[13px]">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[#64748B]">
                      <span>{fw?.title || 'Qualification'} · {g.competency_code}</span>
                      <span className={`px-1.5 py-0.5 rounded border font-sans text-[10px] font-medium ${srcBadge.cls}`}>
                        {srcBadge.label}
                      </span>
                    </div>
                    <h3 className="text-[15px] font-medium text-[#111827] mt-0.5">{g.competency_title}</h3>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-[6px] text-[11px] font-medium border shrink-0 ${gst.cls}`}>
                    {gst.label}
                  </span>
                </div>
                {g.matched_skill_name && (
                  <div className="text-[12px] text-[#475569]">
                    <strong>Closest potential skill:</strong> {g.matched_skill_name} ({Math.round(Number(g.similarity_score) * 100)}% alignment)
                  </div>
                )}
                {g.performance_criteria && g.performance_criteria.length > 0 && (
                  <div className="text-[12px] text-[#475569]">
                    <strong>Performance criteria:</strong>
                    <ul className="list-disc pl-5 mt-1 space-y-0.5">
                      {g.performance_criteria.map((pc, i) => <li key={i}>{pc}</li>)}
                    </ul>
                  </div>
                )}
                <div className="p-3 rounded-[8px] bg-[#F4F6F9] text-[12px] text-[#334155] space-y-1">
                  <div><strong>Gap &amp; evidence status:</strong> {g.missing_evidence}</div>
                  <div className="flex items-center gap-1.5 text-[#0B2545]">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                    <span><strong>Required demonstration:</strong> {g.demonstration_requirement}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
